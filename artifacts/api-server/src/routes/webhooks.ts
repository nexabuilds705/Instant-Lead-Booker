import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, leadsTable, callsTable, settingsTable } from "@workspace/db";
import { HandleTypeformWebhookBody, HandleTypeformWebhookResponse } from "@workspace/api-zod";
import { scoreLead } from "../lib/gemini";
import { initiateOutboundCall } from "../lib/twilio-client";
import { appendLeadToSheet } from "../lib/sheets";
import { logger } from "../lib/logger";

const router: IRouter = Router();

interface TypeformAnswer {
  field: { ref: string; type: string };
  type: string;
  text?: string;
  email?: string;
  phone_number?: string;
  choice?: { label: string };
  long_text?: string;
}

function extractFromAnswers(answers: TypeformAnswer[]): {
  name?: string;
  phone?: string;
  email?: string;
  service?: string;
  description?: string;
} {
  const result: {
    name?: string;
    phone?: string;
    email?: string;
    service?: string;
    description?: string;
  } = {};

  for (const answer of answers) {
    const ref = answer.field?.ref?.toLowerCase() ?? "";
    const type = answer.type;

    if (ref.includes("name") && type === "text") {
      result.name = answer.text;
    } else if ((ref.includes("phone") || ref.includes("mobile")) && type === "phone_number") {
      result.phone = answer.phone_number;
    } else if (ref.includes("email") && type === "email") {
      result.email = answer.email;
    } else if ((ref.includes("service") || ref.includes("type")) && (type === "choice" || type === "text")) {
      result.service = answer.choice?.label ?? answer.text;
    } else if (
      (ref.includes("description") || ref.includes("details") || ref.includes("message")) &&
      (type === "text" || type === "long_text")
    ) {
      result.description = answer.long_text ?? answer.text;
    }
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

  const { form_response } = body.data;
  const answers = form_response.answers as unknown as TypeformAnswer[];
  const extracted = extractFromAnswers(answers);

  const name = extracted.name ?? "Unknown";
  const phone = extracted.phone ?? "";
  const email = extracted.email ?? "";
  const serviceRequested = extracted.service ?? "General enquiry";
  const description = extracted.description ?? "";

  req.log.info({ name, phone, email, serviceRequested }, "Processing Typeform lead");

  // Score the lead with Gemini (start async, resolve below)
  const scorePromise = scoreLead(name, phone, email, serviceRequested, description);

  // Insert lead immediately
  const [lead] = await db
    .insert(leadsTable)
    .values({
      name,
      phone,
      email,
      serviceRequested,
      description,
      status: "new",
      score: 0,
      qualified: false,
      urgency: "medium",
    })
    .returning();

  if (!lead) {
    res.status(500).json({ success: false, message: "Failed to save lead" });
    return;
  }

  req.log.info({ leadId: lead.id }, "Lead created");

  // Respond immediately — processing continues in background
  res.json(
    HandleTypeformWebhookResponse.parse({
      success: true,
      message: `Lead ${lead.id} received`,
    })
  );

  // Background processing
  (async () => {
    try {
      const score = await scorePromise;

      await db
        .update(leadsTable)
        .set({
          score: score.score,
          qualified: score.qualified,
          urgency: score.urgency,
          estimatedValue: score.estimatedValue,
          notes: score.notes,
          status: score.qualified ? "new" : "unqualified",
        })
        .where(eq(leadsTable.id, lead.id));

      logger.info({ leadId: lead.id, score: score.score, qualified: score.qualified }, "Lead scored");

      // Sync to Google Sheets if configured
      const [settings] = await db.select().from(settingsTable).limit(1);
      const spreadsheetId = settings?.sheetsSpreadsheetId;
      if (spreadsheetId) {
        await appendLeadToSheet(spreadsheetId, {
          id: lead.id,
          name,
          phone,
          email,
          serviceRequested,
          description,
          status: score.qualified ? "new" : "unqualified",
          score: score.score,
          qualified: score.qualified,
          urgency: score.urgency,
          estimatedValue: score.estimatedValue,
          notes: score.notes,
          createdAt: lead.createdAt.toISOString(),
        });
      }

      // Only call qualified leads with phone numbers
      if (!score.qualified || !phone) {
        logger.info({ leadId: lead.id }, "Skipping call — lead not qualified or no phone");
        return;
      }

      // Create call record
      const [call] = await db
        .insert(callsTable)
        .values({ leadId: lead.id, status: "initiated" })
        .returning();

      if (!call) return;

      // Initiate outbound call
      const callSid = await initiateOutboundCall(phone, call.id, lead.id);
      if (callSid) {
        await db
          .update(callsTable)
          .set({ twilioCallSid: callSid, status: "ringing" })
          .where(eq(callsTable.id, call.id));

        await db
          .update(leadsTable)
          .set({ status: "calling" })
          .where(eq(leadsTable.id, lead.id));
      }
    } catch (err) {
      logger.error({ err, leadId: lead.id }, "Background lead processing failed");
    }
  })();
});

export default router;
