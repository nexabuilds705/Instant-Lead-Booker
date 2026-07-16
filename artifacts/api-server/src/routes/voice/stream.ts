import type { WebSocket } from "ws";
import { eq } from "drizzle-orm";
import { db, callsTable, leadsTable, settingsTable } from "@workspace/db";
import { deepgramClient, LiveTranscriptionEvents } from "../../lib/deepgram-client";
import { generateAgentResponse, type ConversationMessage } from "../../lib/gemini";
import { synthesizeSpeech } from "../../lib/elevenlabs";
import { getAvailability, createBooking, formatSlotsForSpeech } from "../../lib/calcom";
import { logger } from "../../lib/logger";

interface TwilioMessage {
  event: "connected" | "start" | "media" | "stop" | "mark";
  streamSid?: string;
  start?: {
    callSid: string;
    streamSid: string;
    accountSid: string;
    customParameters: Record<string, string>;
  };
  media?: {
    track: "inbound" | "outbound";
    chunk: string;
    timestamp: string;
    payload: string;
  };
  stop?: {
    callSid: string;
  };
}

function sendAudioToTwilio(ws: WebSocket, streamSid: string, audioBuffer: Buffer): void {
  const chunkSize = 8000; // ~500ms of mulaw 8kHz per chunk
  for (let offset = 0; offset < audioBuffer.length; offset += chunkSize) {
    const chunk = audioBuffer.subarray(offset, offset + chunkSize);
    const message = JSON.stringify({
      event: "media",
      streamSid,
      media: { payload: Buffer.from(chunk).toString("base64") },
    });
    if (ws.readyState === 1 /* OPEN */) {
      ws.send(message);
    }
  }
}

function clearTwilioAudio(ws: WebSocket, streamSid: string): void {
  if (ws.readyState === 1 /* OPEN */) {
    ws.send(JSON.stringify({ event: "clear", streamSid }));
  }
}

export async function handleVoiceStream(ws: WebSocket): Promise<void> {
  let streamSid: string | null = null;
  let callId: number | null = null;
  let leadId: number | null = null;
  let isSpeaking = false;

  const conversationHistory: ConversationMessage[] = [];
  const transcriptParts: string[] = [];
  let currentUtterance = "";
  let utteranceTimer: ReturnType<typeof setTimeout> | null = null;

  let lead: {
    name: string;
    phone: string;
    email: string;
    serviceRequested: string;
    description: string;
  } | null = null;

  let settings: {
    agentName: string;
    agentVoiceId: string;
    systemPrompt: string;
    calcomEventTypeId: string | null;
  } | null = null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let dgConnection: any = null;

  async function speakResponse(text: string): Promise<void> {
    if (!settings || !streamSid) return;
    const audioBuffer = await synthesizeSpeech(text, settings.agentVoiceId);
    if (audioBuffer && ws.readyState === 1 /* OPEN */) {
      isSpeaking = true;
      sendAudioToTwilio(ws, streamSid, audioBuffer);
      isSpeaking = false;
    }
  }

  async function processUtterance(text: string): Promise<void> {
    if (!text.trim() || !lead || !settings || !streamSid) return;

    logger.info({ text, leadId }, "Processing utterance");
    conversationHistory.push({ role: "user", content: text });

    // Barge-in: interrupt agent if speaking
    if (isSpeaking) {
      clearTwilioAudio(ws, streamSid);
      isSpeaking = false;
    }

    const response = await generateAgentResponse(
      settings.systemPrompt,
      settings.agentName,
      lead.name,
      lead.serviceRequested,
      conversationHistory
    );

    if (response.functionCall && settings.calcomEventTypeId) {
      const { name, args } = response.functionCall;

      if (name === "checkAvailability") {
        const slots = await getAvailability(
          settings.calcomEventTypeId,
          args.date as string | undefined
        );
        const followUp = await generateAgentResponse(
          settings.systemPrompt,
          settings.agentName,
          lead.name,
          lead.serviceRequested,
          conversationHistory,
          { name, result: { slots, formattedText: formatSlotsForSpeech(slots) } }
        );
        const agentText = followUp.text || formatSlotsForSpeech(slots);
        conversationHistory.push({ role: "assistant", content: agentText });
        await speakResponse(agentText);
      } else if (name === "bookAppointment") {
        const bookingResult = await createBooking(
          settings.calcomEventTypeId,
          args.startTime as string,
          (args.customerName as string) || lead.name,
          (args.customerEmail as string) || lead.email,
          lead.phone,
          lead.serviceRequested
        );

        if (bookingResult.success && callId) {
          await db
            .update(callsTable)
            .set({
              appointmentBooked: true,
              appointmentTime: bookingResult.startTime
                ? new Date(bookingResult.startTime)
                : undefined,
            })
            .where(eq(callsTable.id, callId));

          if (leadId) {
            await db
              .update(leadsTable)
              .set({ status: "booked" })
              .where(eq(leadsTable.id, leadId));
          }
        }

        const followUp = await generateAgentResponse(
          settings.systemPrompt,
          settings.agentName,
          lead.name,
          lead.serviceRequested,
          conversationHistory,
          { name, result: bookingResult }
        );

        const agentText =
          followUp.text ||
          (bookingResult.success
            ? "Your appointment has been confirmed. You'll receive a confirmation shortly. Is there anything else I can help you with?"
            : "I'm sorry, I wasn't able to complete the booking. Let me have our team contact you directly to arrange a time.");

        conversationHistory.push({ role: "assistant", content: agentText });
        await speakResponse(agentText);
      }
    } else if (response.text) {
      conversationHistory.push({ role: "assistant", content: response.text });
      await speakResponse(response.text);
    }
  }

  ws.on("message", async (data: Buffer | string) => {
    let msg: TwilioMessage;
    try {
      msg = JSON.parse(data.toString()) as TwilioMessage;
    } catch {
      return;
    }

    if (msg.event === "start" && msg.start) {
      streamSid = msg.start.streamSid;
      const params = msg.start.customParameters;
      callId = params.callId ? parseInt(params.callId, 10) : null;
      leadId = params.leadId ? parseInt(params.leadId, 10) : null;

      logger.info({ streamSid, callId, leadId }, "Twilio media stream started");

      // Load lead
      if (leadId) {
        const [leadRow] = await db
          .select()
          .from(leadsTable)
          .where(eq(leadsTable.id, leadId));
        if (leadRow) {
          lead = {
            name: leadRow.name,
            phone: leadRow.phone,
            email: leadRow.email,
            serviceRequested: leadRow.serviceRequested,
            description: leadRow.description,
          };
        }
      }

      // Load settings
      const [settingsRow] = await db.select().from(settingsTable).limit(1);
      if (settingsRow) {
        settings = {
          agentName: settingsRow.agentName,
          agentVoiceId: settingsRow.agentVoiceId,
          systemPrompt: settingsRow.systemPrompt,
          calcomEventTypeId: settingsRow.calcomEventTypeId,
        };
      }

      // Initialize Deepgram live connection
      if (deepgramClient) {
        dgConnection = deepgramClient.listen.live({
          model: "nova-2-phonecall",
          language: "en",
          encoding: "mulaw",
          sample_rate: 8000,
          channels: 1,
          endpointing: 500,
          interim_results: true,
          smart_format: true,
        });

        dgConnection.on(
          LiveTranscriptionEvents.Transcript,
          async (transcriptData: {
            channel?: { alternatives?: Array<{ transcript?: string }> };
            is_final?: boolean;
            speech_final?: boolean;
          }) => {
            const transcript =
              transcriptData.channel?.alternatives?.[0]?.transcript ?? "";
            const speechFinal = transcriptData.speech_final ?? false;

            if (!transcript) return;
            currentUtterance = transcript;

            if (speechFinal) {
              if (utteranceTimer) clearTimeout(utteranceTimer);
              utteranceTimer = setTimeout(async () => {
                const text = currentUtterance.trim();
                currentUtterance = "";
                transcriptParts.push(text);
                if (text) await processUtterance(text);
              }, 300);
            }
          }
        );

        dgConnection.on(LiveTranscriptionEvents.Error, (err: unknown) => {
          logger.error({ err, leadId }, "Deepgram error");
        });

        dgConnection.on(LiveTranscriptionEvents.Close, () => {
          logger.info({ leadId }, "Deepgram connection closed");
        });
      }

      // Send greeting
      setTimeout(async () => {
        if (!lead || !settings || !streamSid) return;
        const greeting = await generateAgentResponse(
          settings.systemPrompt,
          settings.agentName,
          lead.name,
          lead.serviceRequested,
          [
            {
              role: "user",
              content: `[Call started. Greet ${lead.name} who enquired about ${lead.serviceRequested}]`,
            },
          ]
        );
        const greetingText =
          greeting.text ||
          `Hi ${lead.name}, this is ${settings.agentName} calling. I saw you just submitted an enquiry about ${lead.serviceRequested}. Is this a good time to chat?`;
        conversationHistory.push({ role: "assistant", content: greetingText });
        await speakResponse(greetingText);
      }, 1000);
    }

    if (msg.event === "media" && msg.media?.track === "inbound") {
      if (dgConnection) {
        const audioData = Buffer.from(msg.media.payload, "base64");
        dgConnection.send(audioData);
      }
    }

    if (msg.event === "stop") {
      logger.info({ callId, leadId }, "Twilio media stream stopped");

      if (utteranceTimer) clearTimeout(utteranceTimer);
      if (dgConnection) {
        try {
          dgConnection.requestClose();
        } catch {
          /* ignore */
        }
      }

      const fullTranscript = [...transcriptParts, currentUtterance]
        .filter(Boolean)
        .join(" ");

      if (callId && fullTranscript) {
        await db
          .update(callsTable)
          .set({ transcript: fullTranscript })
          .where(eq(callsTable.id, callId));
      }
    }
  });

  ws.on("close", () => {
    logger.info({ callId, leadId }, "WebSocket closed");
    if (utteranceTimer) clearTimeout(utteranceTimer);
    if (dgConnection) {
      try {
        dgConnection.requestClose();
      } catch {
        /* ignore */
      }
    }
  });

  ws.on("error", (err: Error) => {
    logger.error({ err, callId, leadId }, "WebSocket error");
  });
}
