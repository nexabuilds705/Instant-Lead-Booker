import twilio from "twilio";
import { logger } from "./logger";

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
export const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

if (!accountSid || !authToken) {
  logger.warn("Twilio credentials not set — outbound calling disabled");
}

export const twilioClient = accountSid && authToken
  ? twilio(accountSid, authToken)
  : null;

export function getBaseUrl(): string {
  const domains = process.env.REPLIT_DOMAINS;
  if (domains) {
    const first = domains.split(",")[0]?.trim();
    return `https://${first}`;
  }
  // Fallback for local dev
  return process.env.BASE_URL ?? "https://localhost";
}

export async function initiateOutboundCall(
  toNumber: string,
  callId: number,
  leadId: number
): Promise<string | null> {
  if (!twilioClient || !twilioPhoneNumber) {
    logger.warn({ leadId }, "Twilio not configured, skipping outbound call");
    return null;
  }

  const baseUrl = getBaseUrl();
  const twimlUrl = `${baseUrl}/voice/twiml?callId=${callId}&leadId=${leadId}`;
  const statusUrl = `${baseUrl}/voice/status?callId=${callId}`;

  try {
    const call = await twilioClient.calls.create({
      to: toNumber,
      from: twilioPhoneNumber,
      url: twimlUrl,
      statusCallback: statusUrl,
      statusCallbackMethod: "POST",
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
    });

    logger.info({ callSid: call.sid, leadId }, "Outbound call initiated");
    return call.sid;
  } catch (err) {
    logger.error({ err, leadId }, "Failed to initiate outbound call");
    return null;
  }
}
