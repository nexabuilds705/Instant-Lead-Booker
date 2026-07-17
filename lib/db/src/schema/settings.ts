import { pgTable, serial, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  businessName: text("business_name").notNull().default("My Business"),
  agentName: text("agent_name").notNull().default("Alex"),
  agentVoiceId: text("agent_voice_id").notNull().default("EXAVITQu4vr4xnSDxMaL"), // ElevenLabs default voice
  systemPrompt: text("system_prompt").notNull().default(
    "You are Alex, a friendly and professional AI sales assistant for a home services company. Your goal is to greet the customer, understand their needs, answer any questions about our services, and book an appointment if appropriate. Be warm, concise, and helpful. Do not be pushy. If the customer is not ready to book, offer to follow up later."
  ),
  calcomEventTypeId: text("calcom_event_type_id"),
  sheetsSpreadsheetId: text("sheets_spreadsheet_id"),
  // Onboarding fields
  clientName: text("client_name"),
  clientEmail: text("client_email"),
  clientPhone: text("client_phone"),
  industry: text("industry"), // "home_services" | "pool_design" | "real_estate" | "other"
  monthlyVolume: text("monthly_volume"), // "1-20" | "21-100" | "101-300" | "300+"
  crmSoftware: text("crm_software"),
  leadScoringNotes: text("lead_scoring_notes"),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  apiKey: text("api_key"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
