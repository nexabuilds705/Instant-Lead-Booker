import { logger } from "./logger";

const SHEETS_SPREADSHEET_ID = process.env.SHEETS_SPREADSHEET_ID;
const GOOGLE_SERVICE_ACCOUNT_JSON = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

export interface LeadSheetRow {
  id: number;
  name: string;
  phone: string;
  email: string;
  serviceRequested: string;
  description: string;
  status: string;
  score: number;
  qualified: boolean;
  urgency: string;
  estimatedValue: number | null;
  notes: string | null;
  createdAt: string;
}

export async function appendLeadToSheet(
  spreadsheetId: string,
  lead: LeadSheetRow
): Promise<void> {
  if (!GOOGLE_SERVICE_ACCOUNT_JSON) {
    logger.warn("GOOGLE_SERVICE_ACCOUNT_JSON not set — skipping Sheets sync");
    return;
  }

  try {
    // Dynamically import googleapis only when credentials are available
    const { google } = await import("googleapis");
    const credentials = JSON.parse(GOOGLE_SERVICE_ACCOUNT_JSON);
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });

    const sheets = google.sheets({ version: "v4", auth });
    const row = [
      lead.id,
      lead.name,
      lead.phone,
      lead.email,
      lead.serviceRequested,
      lead.description,
      lead.status,
      lead.score,
      lead.qualified ? "Yes" : "No",
      lead.urgency,
      lead.estimatedValue ?? "",
      lead.notes ?? "",
      lead.createdAt,
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "Leads!A:M",
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [row] },
    });

    logger.info({ leadId: lead.id }, "Lead synced to Google Sheets");
  } catch (err) {
    logger.error({ err }, "Failed to sync lead to Google Sheets");
  }
}
