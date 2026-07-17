import type { Response } from "express";
import { logger } from "./logger";

export type SSEEventName =
  | "lead.new"
  | "lead.scored"
  | "lead.calling"
  | "call.started"
  | "call.completed"
  | "connected"
  | "ping";

interface SSEClient {
  id: string;
  res: Response;
}

class SSEManager {
  private clients = new Map<string, SSEClient>();

  /** Register a new SSE client. Returns a cleanup function. */
  add(id: string, res: Response): () => void {
    this.clients.set(id, { id, res });
    logger.debug({ clientId: id, total: this.clients.size }, "SSE client connected");
    return () => {
      this.clients.delete(id);
      logger.debug({ clientId: id, total: this.clients.size }, "SSE client disconnected");
    };
  }

  /** Broadcast an event to all connected dashboard clients. */
  broadcast(event: SSEEventName, data: unknown): void {
    if (this.clients.size === 0) return;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients.values()) {
      try {
        client.res.write(payload);
      } catch {
        this.clients.delete(client.id);
      }
    }
    logger.debug({ event, clients: this.clients.size }, "SSE broadcast");
  }

  get clientCount(): number {
    return this.clients.size;
  }
}

// Singleton shared across all route modules
export const sse = new SSEManager();
