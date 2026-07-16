import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, callsTable, leadsTable, settingsTable } from "@workspace/db";
import { getBaseUrl } from "../../lib/twilio-client";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

// TwiML response — called when lead answers the outbound call
router.post("/voice/twiml", async (req, res): Promise<void> => {
  const callId = req.query.callId as string;
  const leadId = req.query.leadId as string;

  req.log.info({ callId, leadId }, "TwiML requested");

  // Update call status to in-progress
  if (callId) {
    await db
      .update(callsTable)
      .set({ status: "in-progress", startedAt: new Date() })
      .where(eq(callsTable.id, parseInt(callId, 10)));
  }

  const baseUrl = getBaseUrl();
  // WebSocket URL for Twilio Media Streams
  const wsUrl = `wss://${new URL(baseUrl).host}/voice/stream`;

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${wsUrl}">
      <Parameter name="callId" value="${callId ?? ""}"/>
      <Parameter name="leadId" value="${leadId ?? ""}"/>
    </Stream>
  </Connect>
</Response>`;

  res.setHeader("Content-Type", "text/xml");
  res.send(twiml);
});

// Status callback — called by Twilio when call status changes
router.post("/voice/status", async (req, res): Promise<void> => {
  const callId = req.query.callId as string;
  const callStatus = req.body.CallStatus as string;
  const callDuration = req.body.CallDuration as string;

  req.log.info({ callId, callStatus, callDuration }, "Voice status callback");

  if (callId) {
    const id = parseInt(callId, 10);
    const updates: {
      status: string;
      endedAt?: Date;
      duration?: number;
    } = { status: callStatus };

    if (callStatus === "completed" || callStatus === "failed" || callStatus === "no-answer" || callStatus === "busy") {
      updates.endedAt = new Date();
      if (callDuration) {
        updates.duration = parseInt(callDuration, 10);
      }
    }

    await db
      .update(callsTable)
      .set(updates)
      .where(eq(callsTable.id, id));

    // Update lead status if call completed without booking
    if (callStatus === "completed") {
      const [call] = await db.select().from(callsTable).where(eq(callsTable.id, id));
      if (call && !call.appointmentBooked) {
        const [lead] = await db.select().from(leadsTable).where(eq(leadsTable.id, call.leadId));
        if (lead && lead.status === "calling") {
          await db
            .update(leadsTable)
            .set({ status: "qualified" })
            .where(eq(leadsTable.id, call.leadId));
        }
      }
    }

    if (callStatus === "no-answer" || callStatus === "failed" || callStatus === "busy") {
      const [call] = await db.select().from(callsTable).where(eq(callsTable.id, id));
      if (call) {
        await db
          .update(leadsTable)
          .set({ status: "new" })
          .where(eq(leadsTable.id, call.leadId));
      }
    }
  }

  res.sendStatus(200);
});

export default router;
