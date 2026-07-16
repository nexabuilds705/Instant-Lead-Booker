import { GoogleGenAI, Type } from "@google/genai";
import { logger } from "./logger";

if (!process.env.GEMINI_API_KEY) {
  logger.warn("GEMINI_API_KEY not set — lead scoring and AI responses will be disabled");
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

export interface LeadScoreResult {
  score: number; // 0-100
  qualified: boolean;
  urgency: "low" | "medium" | "high";
  estimatedValue: number | null;
  notes: string;
}

export async function scoreLead(
  name: string,
  phone: string,
  email: string,
  serviceRequested: string,
  description: string
): Promise<LeadScoreResult> {
  if (!ai) {
    logger.warn("Gemini not configured, returning default lead score");
    return {
      score: 50,
      qualified: true,
      urgency: "medium",
      estimatedValue: null,
      notes: "Auto-qualified (AI scoring not configured)",
    };
  }

  const prompt = `You are a lead qualification assistant for a home services company in the UAE.

Analyze this inbound lead and return a JSON object with qualification details.

Lead:
- Name: ${name}
- Phone: ${phone}
- Email: ${email}
- Service Requested: ${serviceRequested}
- Description: ${description}

Return ONLY a valid JSON object with these fields:
{
  "score": <integer 0-100, where 100 is highest quality lead>,
  "qualified": <boolean, true if worth pursuing>,
  "urgency": <"low" | "medium" | "high">,
  "estimatedValue": <number in AED or null if unknown>,
  "notes": <string, 1-2 sentences about the lead quality and recommended approach>
}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 512,
      },
    });

    const text = response.text ?? "{}";
    const parsed = JSON.parse(text) as Record<string, unknown>;
    return {
      score: Math.min(100, Math.max(0, Number(parsed.score) || 50)),
      qualified: Boolean(parsed.qualified ?? true),
      urgency: (["low", "medium", "high"].includes(parsed.urgency as string)
        ? parsed.urgency
        : "medium") as "low" | "medium" | "high",
      estimatedValue: parsed.estimatedValue ? Number(parsed.estimatedValue) : null,
      notes: String(parsed.notes || ""),
    };
  } catch (err) {
    logger.error({ err }, "Failed to score lead with Gemini");
    return {
      score: 50,
      qualified: true,
      urgency: "medium",
      estimatedValue: null,
      notes: "Auto-qualified (AI scoring error)",
    };
  }
}

export interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AgentResponse {
  text: string;
  functionCall?: {
    name: string;
    args: Record<string, unknown>;
  };
}

export async function generateAgentResponse(
  systemPrompt: string,
  agentName: string,
  leadName: string,
  serviceRequested: string,
  conversationHistory: ConversationMessage[],
  functionResult?: { name: string; result: unknown }
): Promise<AgentResponse> {
  if (!ai) {
    return {
      text: `Hi ${leadName}, I'm ${agentName}. I'm having trouble connecting right now, but someone from our team will follow up with you shortly regarding your ${serviceRequested} request.`,
    };
  }

  // Cast needed because TypeScript struggles with the union of two FunctionDeclaration shapes
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tools: any[] = [
    {
      functionDeclarations: [
        {
          name: "checkAvailability",
          description:
            "Check available appointment slots. Call this when the customer wants to schedule an appointment.",
          parameters: {
            type: Type.OBJECT,
            properties: {
              date: {
                type: Type.STRING,
                description: "Date to check in YYYY-MM-DD format, or 'any' for next available",
              },
            },
            required: ["date"],
          },
        },
        {
          name: "bookAppointment",
          description:
            "Book an appointment for the customer. Only call this after the customer has confirmed a specific time slot.",
          parameters: {
            type: Type.OBJECT,
            properties: {
              startTime: { type: Type.STRING, description: "ISO 8601 datetime for appointment start" },
              customerName: { type: Type.STRING, description: "Full name of the customer" },
              customerEmail: { type: Type.STRING, description: "Email address of the customer" },
              customerPhone: { type: Type.STRING, description: "Phone number of the customer" },
              notes: { type: Type.STRING, description: "Notes about the service required" },
            },
            required: ["startTime", "customerName", "customerEmail"],
          },
        },
      ],
    },
  ];

  const systemInstruction = `${systemPrompt}

You are speaking with ${leadName} about their ${serviceRequested} request.
Keep responses brief and conversational — this is a phone call, not a chat.
Speak naturally as if you are ${agentName}.
Do not use bullet points, numbered lists, or markdown formatting.
If the customer wants to book, use the checkAvailability and bookAppointment functions.`;

  const contents = conversationHistory.map((m) => ({
    role: m.role === "assistant" ? ("model" as const) : ("user" as const),
    parts: [{ text: m.content }],
  }));

  // Append function result if provided
  if (functionResult) {
    contents.push({
      role: "model" as const,
      parts: [
        {
          functionCall: {
            name: functionResult.name,
            args: {},
          },
        } as never,
      ],
    });
    contents.push({
      role: "user" as const,
      parts: [
        {
          functionResponse: {
            name: functionResult.name,
            response: { result: functionResult.result },
          },
        } as never,
      ],
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction,
        maxOutputTokens: 512,
        tools,
      },
    });

    const candidate = response.candidates?.[0];
    if (!candidate) return { text: "I'm sorry, could you repeat that?" };

    const part = candidate.content?.parts?.[0];
    if (!part) return { text: "I'm sorry, could you repeat that?" };

    if ("functionCall" in part && part.functionCall) {
      return {
        text: "",
        functionCall: {
          name: part.functionCall.name ?? "",
          args: (part.functionCall.args as Record<string, unknown>) ?? {},
        },
      };
    }

    return { text: (part as { text?: string }).text ?? "I'm sorry, could you repeat that?" };
  } catch (err) {
    logger.error({ err }, "Gemini agent response failed");
    return { text: "I'm sorry, I didn't catch that. Could you say that again?" };
  }
}
