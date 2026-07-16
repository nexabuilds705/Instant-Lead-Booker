import { createClient, LiveTranscriptionEvents } from "@deepgram/sdk";
import { logger } from "./logger";

if (!process.env.DEEPGRAM_API_KEY) {
  logger.warn("DEEPGRAM_API_KEY not set — speech transcription disabled");
}

export const deepgramClient = process.env.DEEPGRAM_API_KEY
  ? createClient(process.env.DEEPGRAM_API_KEY)
  : null;

export { LiveTranscriptionEvents };
