# Lead Agent

An AI-powered inbound lead qualification and booking system for home service businesses. Receives leads from Typeform, scores them with Gemini AI, calls them immediately via Twilio, conducts a natural voice conversation using Deepgram STT + Gemini reasoning + ElevenLabs TTS, and books appointments through Cal.com — all without human intervention.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/dashboard run dev` — run the dashboard (dynamic port)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Required Env Vars / Secrets

| Key | Purpose |
|-----|---------|
| `DATABASE_URL` | Postgres connection string (auto-provisioned) |
| `GEMINI_API_KEY` | Google AI API key for lead scoring + voice reasoning |
| `TWILIO_ACCOUNT_SID` | Twilio account SID |
| `TWILIO_AUTH_TOKEN` | Twilio auth token |
| `TWILIO_PHONE_NUMBER` | Twilio phone number for outbound calls |
| `DEEPGRAM_API_KEY` | Deepgram API key for STT |
| `ELEVENLABS_API_KEY` | ElevenLabs API key for TTS |
| `CALCOM_API_KEY` | Cal.com API key for booking |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | (Optional) Google service account JSON for Sheets sync |

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + WebSocket server (`ws`) for Twilio Media Streams
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Voice pipeline: Twilio → Deepgram STT → Gemini → ElevenLabs TTS → Twilio
- Scheduling: Cal.com v1 API
- Build: esbuild (CJS bundle)
- Dashboard: React + Vite + TanStack Query + Wouter

## Where things live

- `artifacts/api-server/src/routes/` — all API route handlers
- `artifacts/api-server/src/routes/voice/` — Twilio TwiML + WebSocket stream handler
- `artifacts/api-server/src/lib/` — external service clients (Gemini, Twilio, Deepgram, ElevenLabs, Cal.com, Sheets)
- `lib/db/src/schema/` — Drizzle schema (leads, calls, settings tables)
- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for all contracts)
- `artifacts/dashboard/src/` — React dashboard UI

## Architecture decisions

- **Immediate response on webhook**: Typeform webhook returns 200 instantly; lead scoring, Sheets sync, and Twilio call happen in a background async IIFE to avoid Typeform timeout.
- **WebSocket on same port as HTTP**: The HTTP server handles `/voice/stream` upgrades via the `upgrade` event, so Twilio Media Streams connect to the same port as the REST API.
- **ElevenLabs ulaw_8000 output**: ElevenLabs streams audio in mulaw 8kHz format, which Twilio's Media Streams accept directly — no audio conversion library needed.
- **Graceful degradation**: Each external service (Gemini, Twilio, Deepgram, ElevenLabs) logs a warning and returns a safe default if its env var is missing, so the server starts without all keys.
- **Settings row auto-created**: The first GET /settings call creates the default settings row if none exists.

## Typeform Setup

In Typeform, add a webhook pointing to: `https://<your-domain>/api/webhooks/typeform`

Ensure form field references (`ref`) contain these keywords for auto-extraction:
- `name` → customer name
- `phone` or `mobile` → phone number
- `email` → email address
- `service` or `type` → service requested
- `description`, `details`, or `message` → description

## Twilio Setup

1. Point your Twilio number's voice webhook to: `https://<your-domain>/api/voice/twiml`
2. The Media Stream WebSocket connects to: `wss://<your-domain>/voice/stream`
3. Status callbacks go to: `https://<your-domain>/api/voice/status`

## Product

The Lead Agent Dashboard provides:
- **Mission Control** — live KPIs: total leads, qualified, booked, calls today, conversion rate, avg call duration
- **Lead Pipeline** — filterable list of all leads with status, score, urgency, service type
- **Lead Detail** — full lead info, call history, transcript viewer, manual status override
- **Call Log** — all calls with duration, booking status, transcript previews
- **Settings** — configure business name, agent name, ElevenLabs voice ID, system prompt, Cal.com event type, Google Sheets ID

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- `Math.random()` is disabled in the durable PTC runtime — use fixed values or `crypto.randomUUID()` in CodeExecution.
- After adding new DB schema tables, always run `pnpm --filter @workspace/db run push` to apply changes.
- The API server bundles to ~10MB with all dependencies (twilio, googleapis, deepgram, etc.) — this is expected.
- After any change to `lib/api-spec/openapi.yaml`, run codegen and restart the API server.
