import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, callsTable, leadsTable } from "@workspace/db";
import {
  ListCallsQueryParams,
  ListCallsResponse,
  GetCallParams,
  GetCallResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/calls", async (req, res): Promise<void> => {
  const query = ListCallsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { limit = 50 } = query.data;

  const rows = await db
    .select({
      id: callsTable.id,
      leadId: callsTable.leadId,
      twilioCallSid: callsTable.twilioCallSid,
      status: callsTable.status,
      duration: callsTable.duration,
      transcript: callsTable.transcript,
      recordingUrl: callsTable.recordingUrl,
      appointmentBooked: callsTable.appointmentBooked,
      appointmentTime: callsTable.appointmentTime,
      startedAt: callsTable.startedAt,
      endedAt: callsTable.endedAt,
      createdAt: callsTable.createdAt,
      leadName: leadsTable.name,
      leadPhone: leadsTable.phone,
      leadService: leadsTable.serviceRequested,
    })
    .from(callsTable)
    .leftJoin(leadsTable, eq(callsTable.leadId, leadsTable.id))
    .orderBy(desc(callsTable.createdAt))
    .limit(limit);

  const results = rows.map((r) => ({
    ...r,
    leadName: r.leadName ?? "Unknown",
    leadPhone: r.leadPhone ?? "",
    leadService: r.leadService ?? "",
  }));

  res.json(ListCallsResponse.parse(results));
});

router.get("/calls/:id", async (req, res): Promise<void> => {
  const params = GetCallParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = await db
    .select({
      id: callsTable.id,
      leadId: callsTable.leadId,
      twilioCallSid: callsTable.twilioCallSid,
      status: callsTable.status,
      duration: callsTable.duration,
      transcript: callsTable.transcript,
      recordingUrl: callsTable.recordingUrl,
      appointmentBooked: callsTable.appointmentBooked,
      appointmentTime: callsTable.appointmentTime,
      startedAt: callsTable.startedAt,
      endedAt: callsTable.endedAt,
      createdAt: callsTable.createdAt,
      leadName: leadsTable.name,
      leadPhone: leadsTable.phone,
      leadService: leadsTable.serviceRequested,
    })
    .from(callsTable)
    .leftJoin(leadsTable, eq(callsTable.leadId, leadsTable.id))
    .where(eq(callsTable.id, params.data.id));

  if (!row) {
    res.status(404).json({ error: "Call not found" });
    return;
  }

  const result = {
    ...row,
    leadName: row.leadName ?? "Unknown",
    leadPhone: row.leadPhone ?? "",
    leadService: row.leadService ?? "",
  };

  res.json(GetCallResponse.parse(result));
});

export default router;
