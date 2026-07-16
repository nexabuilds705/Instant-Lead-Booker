import { Router, type IRouter } from "express";
import { eq, count, avg, and, gte, sql } from "drizzle-orm";
import { db, leadsTable, callsTable } from "@workspace/db";
import {
  GetDashboardStatsResponse,
  GetDashboardActivityQueryParams,
  GetDashboardActivityResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/dashboard/stats", async (_req, res): Promise<void> => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    totalLeadsResult,
    qualifiedLeadsResult,
    bookedResult,
    callsTodayResult,
    totalCallsResult,
    avgDurationResult,
  ] = await Promise.all([
    db.select({ count: count() }).from(leadsTable),
    db.select({ count: count() }).from(leadsTable).where(eq(leadsTable.qualified, true)),
    db.select({ count: count() }).from(leadsTable).where(eq(leadsTable.status, "booked")),
    db.select({ count: count() }).from(callsTable).where(gte(callsTable.createdAt, today)),
    db.select({ count: count() }).from(callsTable),
    db
      .select({ avg: avg(callsTable.duration) })
      .from(callsTable)
      .where(and(eq(callsTable.status, "completed"), sql`${callsTable.duration} IS NOT NULL`)),
  ]);

  const totalLeads = totalLeadsResult[0]?.count ?? 0;
  const qualifiedLeads = qualifiedLeadsResult[0]?.count ?? 0;
  const bookedAppointments = bookedResult[0]?.count ?? 0;
  const callsToday = callsTodayResult[0]?.count ?? 0;
  const totalCallsAllTime = totalCallsResult[0]?.count ?? 0;
  const avgCallDurationSeconds = Number(avgDurationResult[0]?.avg ?? 0);
  const conversionRate = totalLeads > 0 ? (bookedAppointments / totalLeads) * 100 : 0;

  res.json(
    GetDashboardStatsResponse.parse({
      totalLeads,
      qualifiedLeads,
      bookedAppointments,
      callsToday,
      conversionRate: Math.round(conversionRate * 10) / 10,
      avgCallDurationSeconds: Math.round(avgCallDurationSeconds),
      totalCallsAllTime,
    })
  );
});

router.get("/dashboard/activity", async (req, res): Promise<void> => {
  const query = GetDashboardActivityQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { limit = 20 } = query.data;

  // Combine recent leads and calls into a unified activity feed
  const recentLeads = await db
    .select()
    .from(leadsTable)
    .orderBy(sql`${leadsTable.createdAt} DESC`)
    .limit(limit);

  const recentCalls = await db
    .select({
      id: callsTable.id,
      leadId: callsTable.leadId,
      status: callsTable.status,
      appointmentBooked: callsTable.appointmentBooked,
      createdAt: callsTable.createdAt,
      leadName: leadsTable.name,
      leadService: leadsTable.serviceRequested,
    })
    .from(callsTable)
    .leftJoin(leadsTable, eq(callsTable.leadId, leadsTable.id))
    .orderBy(sql`${callsTable.createdAt} DESC`)
    .limit(limit);

  const activities: {
    id: string;
    type: string;
    title: string;
    description: string;
    leadId: number | null;
    createdAt: Date;
  }[] = [];

  for (const lead of recentLeads) {
    activities.push({
      id: `lead-${lead.id}`,
      type: "lead_received",
      title: `New lead: ${lead.name}`,
      description: `${lead.serviceRequested} — Score ${lead.score}/100`,
      leadId: lead.id,
      createdAt: lead.createdAt,
    });

    if (lead.qualified) {
      activities.push({
        id: `qualified-${lead.id}`,
        type: "lead_qualified",
        title: `Lead qualified: ${lead.name}`,
        description: `Urgency: ${lead.urgency}`,
        leadId: lead.id,
        createdAt: lead.updatedAt,
      });
    }

    if (lead.status === "booked") {
      activities.push({
        id: `booked-${lead.id}`,
        type: "appointment_booked",
        title: `Appointment booked: ${lead.name}`,
        description: `${lead.serviceRequested}`,
        leadId: lead.id,
        createdAt: lead.updatedAt,
      });
    }
  }

  for (const call of recentCalls) {
    const name = call.leadName ?? "Unknown";
    if (call.status === "in-progress") {
      activities.push({
        id: `call-start-${call.id}`,
        type: "call_started",
        title: `Call started: ${name}`,
        description: `${call.leadService ?? "Service enquiry"}`,
        leadId: call.leadId,
        createdAt: call.createdAt,
      });
    } else if (call.status === "completed") {
      activities.push({
        id: `call-end-${call.id}`,
        type: "call_completed",
        title: `Call completed: ${name}`,
        description: call.appointmentBooked ? "Appointment booked" : "No booking",
        leadId: call.leadId,
        createdAt: call.createdAt,
      });
    }
  }

  // Sort by date descending and take top N
  activities.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const trimmed = activities.slice(0, limit);

  res.json(
    GetDashboardActivityResponse.parse(
      trimmed.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }))
    )
  );
});

export default router;
