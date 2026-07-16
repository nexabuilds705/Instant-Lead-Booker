import { logger } from "./logger";

const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;

if (!ELEVENLABS_API_KEY) {
  logger.warn("ELEVENLABS_API_KEY not set — TTS disabled");
}

/**
 * Stream TTS audio from ElevenLabs and collect into a buffer.
 * Returns mulaw 8000Hz audio suitable for Twilio Media Streams.
 */
export async function synthesizeSpeech(
  text: string,
  voiceId: string
): Promise<Buffer | null> {
  if (!ELEVENLABS_API_KEY) {
    return null;
  }

  const trimmed = text.trim();
  if (!trimmed) return null;

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream?output_format=ulaw_8000`,
      {
        method: "POST",
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: trimmed,
          model_id: "eleven_turbo_v2_5",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            speed: 1.0,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      logger.error({ status: response.status, errText }, "ElevenLabs TTS error");
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (err) {
    logger.error({ err }, "ElevenLabs TTS request failed");
    return null;
  }
}
