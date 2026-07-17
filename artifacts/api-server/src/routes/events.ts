import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { sse } from "../lib/sse";

const router: IRouter = Router();

/**
 * GET /events
 * Server-Sent Events stream for real-time dashboard updates.
 * Dashboard clients connect here and receive lead/call events as they happen.
 */
router.get("/events", (req, res): void => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // disable Nginx buffering if present
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.flushHeaders();

  const id      = randomUUID();
  const cleanup = sse.add(id, res);

  // Send connection confirmation
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId: id, ts: Date.now() })}\n\n`);

  // Heartbeat every 25 s to keep proxies from closing idle connections
  const heartbeat = setInterval(() => {
    res.write(`:ping\n\n`);
  }, 25_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    cleanup();
  });
});

export default router;
