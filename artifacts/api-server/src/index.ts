import http from "http";
import { WebSocketServer } from "ws";
import app from "./app";
import { logger } from "./lib/logger";
import { handleVoiceStream } from "./routes/voice/stream";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = http.createServer(app);

// WebSocket server for Twilio Media Streams
const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (ws) => {
  handleVoiceStream(ws).catch((err) => {
    logger.error({ err }, "Voice stream handler error");
  });
});

// Upgrade HTTP connections to WebSocket for /voice/stream
server.on("upgrade", (request, socket, head) => {
  const url = request.url ?? "";
  const pathname = url.split("?")[0];

  if (pathname === "/voice/stream") {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  } else {
    socket.destroy();
  }
});

server.listen(port, (err?: Error) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
