import { Router, type IRouter } from "express";
import cors from "cors";
import { eq } from "drizzle-orm";
import { db, leadsTable, callsTable, settingsTable } from "@workspace/db";
import { HandleTypeformWebhookBody, HandleTypeformWebhookResponse } from "@workspace/api-zod";
import { scoreLead } from "../lib/gemini";
import { initiateOutboundCall } from "../lib/twilio-client";
import { appendLeadToSheet } from "../lib/sheets";
import { logger } from "../lib/logger";
import { sse } from "../lib/sse";

const router: IRouter = Router();

// ─── Shared pipeline logic ────────────────────────────────────────────────────

type NewLead = { id: number; name: string; phone: string; email: string; serviceRequested: string; description: string; createdAt: Date };

async function runLeadPipeline(lead: NewLead) {
  try {
    const score = await scoreLead(lead.name, lead.phone, lead.email, lead.serviceRequested, lead.description);

    const [updated] = await db
      .update(leadsTable)
      .set({
        score:          score.score,
        qualified:      score.qualified,
        urgency:        score.urgency,
        estimatedValue: score.estimatedValue,
        notes:          score.notes,
        status:         score.qualified ? "new" : "unqualified",
      })
      .where(eq(leadsTable.id, lead.id))
      .returning();

    logger.info({ leadId: lead.id, score: score.score, qualified: score.qualified }, "Lead scored");

    // Push scoring result to dashboard
    sse.broadcast("lead.scored", {
      id:        lead.id,
      score:     score.score,
      qualified: score.qualified,
      urgency:   score.urgency,
      status:    score.qualified ? "new" : "unqualified",
    });

    const [settings] = await db.select().from(settingsTable).limit(1);
    if (settings?.sheetsSpreadsheetId) {
      await appendLeadToSheet(settings.sheetsSpreadsheetId, {
        id: lead.id, name: lead.name, phone: lead.phone, email: lead.email,
        serviceRequested: lead.serviceRequested, description: lead.description,
        status: score.qualified ? "new" : "unqualified",
        score: score.score, qualified: score.qualified,
        urgency: score.urgency, estimatedValue: score.estimatedValue,
        notes: score.notes, createdAt: lead.createdAt.toISOString(),
      });
    }

    if (!score.qualified || !lead.phone) {
      logger.info({ leadId: lead.id }, "Skipping call — not qualified or no phone");
      return;
    }

    const [call] = await db
      .insert(callsTable)
      .values({ leadId: lead.id, status: "initiated" })
      .returning();

    if (!call) return;

    const callSid = await initiateOutboundCall(lead.phone, call.id, lead.id);
    if (callSid) {
      await db.update(callsTable).set({ twilioCallSid: callSid, status: "ringing" }).where(eq(callsTable.id, call.id));
      await db.update(leadsTable).set({ status: "calling" }).where(eq(leadsTable.id, lead.id));

      // Push call-started to dashboard
      sse.broadcast("lead.calling", { id: lead.id, callId: call.id, status: "calling" });
      sse.broadcast("call.started", { callId: call.id, leadId: lead.id, leadName: lead.name });
    }
  } catch (err) {
    logger.error({ err, leadId: lead.id }, "Background lead processing failed");
  }
}

// ─── Field extraction ─────────────────────────────────────────────────────────

type AnyBody = Record<string, unknown>;

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function extractGenericFields(body: AnyBody) {
  const firstName = str(body.first_name ?? body.firstName);
  const lastName  = str(body.last_name  ?? body.lastName);
  const combined  = firstName && lastName ? `${firstName} ${lastName}` : (firstName ?? lastName);

  const name             = str(body.name ?? body.fullName ?? body.full_name) ?? combined ?? "Unknown";
  const phone            = str(body.phone ?? body.phoneNumber ?? body.phone_number ?? body.mobile ?? body.tel ?? body.telephone) ?? "";
  const email            = str(body.email ?? body.emailAddress ?? body.email_address) ?? "";
  const serviceRequested = str(body.service ?? body.serviceRequested ?? body.service_requested ?? body.serviceType ?? body.service_type ?? body.subject ?? body.topic ?? body.enquiry) ?? "General enquiry";
  const description      = str(body.description ?? body.message ?? body.body ?? body.notes ?? body.comments ?? body.details ?? body.question) ?? "";

  const rawUrgency = str(body.urgency ?? body.priority);
  const urgency: "low" | "medium" | "high" = rawUrgency === "high" || rawUrgency === "urgent" ? "high" : rawUrgency === "low" ? "low" : "medium";

  return { name, phone, email, serviceRequested, description, urgency };
}

// ─── Generic lead webhook ─────────────────────────────────────────────────────

router.post(
  "/webhooks/lead",
  cors({ origin: "*", methods: ["POST", "OPTIONS"] }),
  async (req, res): Promise<void> => {
    const [settings] = await db.select().from(settingsTable).limit(1);

    if (settings?.apiKey) {
      const provided =
        req.headers["x-api-key"] ??
        req.headers["authorization"]?.toString().replace(/^Bearer\s+/i, "") ??
        (req.query as Record<string, string>).api_key;

      if (provided !== settings.apiKey) {
        res.status(401).json({ success: false, message: "Invalid API key" });
        return;
      }
    }

    const body   = (req.body ?? {}) as AnyBody;
    const fields = extractGenericFields(body);

    req.log.info({ name: fields.name, phone: fields.phone, service: fields.serviceRequested }, "Generic lead webhook");

    const [lead] = await db
      .insert(leadsTable)
      .values({ ...fields, status: "new", score: 0, qualified: false })
      .returning();

    if (!lead) {
      res.status(500).json({ success: false, message: "Failed to save lead" });
      return;
    }

    // Immediately push to all connected dashboard clients
    sse.broadcast("lead.new", {
      id:               lead.id,
      name:             lead.name,
      phone:            lead.phone,
      email:            lead.email,
      serviceRequested: lead.serviceRequested,
      status:           "new",
      score:            0,
      qualified:        false,
      urgency:          lead.urgency,
      createdAt:        lead.createdAt,
    });

    req.log.info({ leadId: lead.id }, "Lead created via generic webhook");
    res.json({ success: true, message: `Lead ${lead.id} received`, leadId: lead.id });

    void runLeadPipeline(lead);
  }
);

// ─── Direct POST /leads ───────────────────────────────────────────────────────

router.post("/leads", async (req, res): Promise<void> => {
  const body   = (req.body ?? {}) as AnyBody;
  const fields = extractGenericFields(body);

  if (!fields.name || !fields.phone) {
    res.status(400).json({ error: "name and phone are required" });
    return;
  }

  const [lead] = await db
    .insert(leadsTable)
    .values({ ...fields, status: "new", score: 0, qualified: false })
    .returning();

  if (!lead) {
    res.status(500).json({ error: "Failed to create lead" });
    return;
  }

  sse.broadcast("lead.new", {
    id: lead.id, name: lead.name, phone: lead.phone, email: lead.email,
    serviceRequested: lead.serviceRequested, status: "new", score: 0,
    qualified: false, urgency: lead.urgency, createdAt: lead.createdAt,
  });

  res.status(201).json(lead);
  void runLeadPipeline(lead);
});

// ─── Typeform webhook ─────────────────────────────────────────────────────────

interface TypeformAnswer {
  field: { ref: string; type: string };
  type: string;
  text?: string;
  email?: string;
  phone_number?: string;
  choice?: { label: string };
  long_text?: string;
}

function extractFromAnswers(answers: TypeformAnswer[]) {
  const result: { name?: string; phone?: string; email?: string; service?: string; description?: string } = {};
  for (const answer of answers) {
    const ref  = answer.field?.ref?.toLowerCase() ?? "";
    const type = answer.type;
    if (ref.includes("name")   && type === "text")         result.name        = answer.text;
    else if ((ref.includes("phone") || ref.includes("mobile")) && type === "phone_number") result.phone = answer.phone_number;
    else if (ref.includes("email")  && type === "email")   result.email       = answer.email;
    else if ((ref.includes("service") || ref.includes("type")) && (type === "choice" || type === "text")) result.service = answer.choice?.label ?? answer.text;
    else if ((ref.includes("description") || ref.includes("details") || ref.includes("message")) && (type === "text" || type === "long_text")) result.description = answer.long_text ?? answer.text;
  }
  return result;
}

router.post("/webhooks/typeform", async (req, res): Promise<void> => {
  const body = HandleTypeformWebhookBody.safeParse(req.body);
  if (!body.success) {
    req.log.warn({ error: body.error.message }, "Invalid Typeform webhook payload");
    res.status(400).json({ success: false, message: "Invalid payload" });
    return;
  }

  const extracted        = extractFromAnswers(body.data.form_response.answers as unknown as TypeformAnswer[]);
  const name             = extracted.name    ?? "Unknown";
  const phone            = extracted.phone   ?? "";
  const email            = extracted.email   ?? "";
  const serviceRequested = extracted.service ?? "General enquiry";
  const description      = extracted.description ?? "";

  const [lead] = await db
    .insert(leadsTable)
    .values({ name, phone, email, serviceRequested, description, status: "new", score: 0, qualified: false, urgency: "medium" })
    .returning();

  if (!lead) {
    res.status(500).json({ success: false, message: "Failed to save lead" });
    return;
  }

  sse.broadcast("lead.new", { id: lead.id, name, phone, email, serviceRequested, status: "new", score: 0, qualified: false, urgency: "medium", createdAt: lead.createdAt });

  res.json(HandleTypeformWebhookResponse.parse({ success: true, message: `Lead ${lead.id} received` }));
  void runLeadPipeline(lead);
});

export default router;
