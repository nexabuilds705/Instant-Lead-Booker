import { pgTable, serial, integer, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const callsTable = pgTable("calls", {
  id: serial("id").primaryKey(),
  leadId: integer("lead_id").notNull(),
  twilioCallSid: text("twilio_call_sid"),
  status: text("status").notNull().default("initiated"), // initiated, ringing, in-progress, completed, failed, no-answer, busy, canceled
  duration: integer("duration"), // seconds
  transcript: text("transcript"),
  recordingUrl: text("recording_url"),
  appointmentBooked: boolean("appointment_booked").notNull().default(false),
  appointmentTime: timestamp("appointment_time", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertCallSchema = createInsertSchema(callsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertCall = z.infer<typeof insertCallSchema>;
export type Call = typeof callsTable.$inferSelect;
