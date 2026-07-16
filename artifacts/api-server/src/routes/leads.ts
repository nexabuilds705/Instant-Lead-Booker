import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, leadsTable, callsTable } from "@workspace/db";
import {
  GetLeadParams,
  UpdateLeadParams,
  UpdateLeadBody,
  GetLeadResponse,
  UpdateLeadResponse,
  ListLeadsResponse,
  ListLeadsQueryParams,
  GetLeadCallsParams,
  GetLeadCallsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/leads", async (req, res): Promise<void> => {
  const query = ListLeadsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { status, limit = 50, offset = 0 } = query.data;

  const rows = status
    ? await db
        .select()
        .from(leadsTable)
        .where(eq(leadsTable.status, status))
        .orderBy(desc(leadsTable.createdAt))
        .limit(limit)
        .offset(offset)
    : await db
        .select()
        .from(leadsTable)
        .orderBy(desc(leadsTable.createdAt))
        .limit(limit)
        .offset(offset);

  res.json(ListLeadsResponse.parse(rows));
});

router.get("/leads/:id", async (req, res): Promise<void> => {
  const params = GetLeadParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [lead] = await db
    .select()
    .from(leadsTable)
    .where(eq(leadsTable.id, params.data.id));

  if (!lead) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  res.json(GetLeadResponse.parse(lead));
});

router.patch("/leads/:id", async (req, res): Promise<void> => {
  const params = UpdateLeadParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateLeadBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [lead] = await db
    .update(leadsTable)
    .set(body.data)
    .where(eq(leadsTable.id, params.data.id))
    .returning();

  if (!lead) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  res.json(UpdateLeadResponse.parse(lead));
});

router.get("/leads/:id/calls", async (req, res): Promise<void> => {
  const params = GetLeadCallsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [lead] = await db
    .select()
    .from(leadsTable)
    .where(eq(leadsTable.id, params.data.id));

  if (!lead) {
    res.status(404).json({ error: "Lead not found" });
    return;
  }

  const calls = await db
    .select()
    .from(callsTable)
    .where(eq(callsTable.leadId, params.data.id))
    .orderBy(desc(callsTable.createdAt));

  const withLeadInfo = calls.map((c) => ({
    ...c,
    leadName: lead.name,
    leadPhone: lead.phone,
    leadService: lead.serviceRequested,
  }));

  res.json(GetLeadCallsResponse.parse(withLeadInfo));
});

export default router;
