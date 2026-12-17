// The app's own server (F53, constitution Art. V.2): Next.js answers every request, and the app's
// WebSocket, which pushes each tab its list of resumes and its run's progress, is accepted here,
// since Next.js route handlers can't accept WebSockets. It listens on 127.0.0.1 only (Art. III.6).
//
// Node runs this file as it is (it strips the types itself), outside the Next.js bundle, so it
// imports nothing from src/: the socket's handler lives in src/app/live.ts, which
// src/instrumentation.ts puts on globalThis when Next.js starts.

import { createServer } from "node:http";
import type { Duplex } from "node:stream";
import next from "next";
import { WebSocketServer } from "ws";

/** The same as `LIVE_PATH` in src/app/live-protocol.ts. */
const LIVE_PATH = "/api/live";
/** The same as `LIVE_HOOK` in src/app/live.ts. */
const LIVE_HOOK = "resumeManagerLive";

// The shapes of src/app/live.ts.
interface LiveRequest {
  origin?: string;
  host?: string;
  cookie?: string;
}
interface LiveConnection {
  message(data: string): void;
  closed(): void;
}
interface LiveHook {
  allows(request: LiveRequest): boolean;
  connect(request: LiveRequest, socket: { send(data: string): void; close(): void }): LiveConnection;
}

const dev = process.env.NODE_ENV !== "production";
const hostname = "127.0.0.1";
const port = Number(process.env.PORT ?? 3000);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
await app.prepare();
const nextUpgrade = app.getUpgradeHandler();
// A tab only sends small follow and unfollow messages.
const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });

/** Whether the missing handler was reported already. */
let warned = false;

/** Answers an upgrade that can't become a socket, and closes the connection. */
function refuse(socket: Duplex, status: string) {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
}

const server = createServer((request, response) => {
  void handle(request, response);
});

server.on("upgrade", (request, socket, head) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  // Every other upgrade is Next.js's own, such as hot reload in dev.
  if (path !== LIVE_PATH) {
    void nextUpgrade(request, socket, head);
    return;
  }
  const live = (globalThis as Record<string, unknown>)[LIVE_HOOK] as LiveHook | undefined;
  const from: LiveRequest = { origin: request.headers.origin, host: request.headers.host, cookie: request.headers.cookie };
  // Not started yet: the tab tries again in 2 seconds.
  if (!live) {
    if (!warned) console.error("The app's WebSocket isn't ready: src/instrumentation.ts hasn't put its handler on globalThis.");
    warned = true;
    return refuse(socket, "503 Service Unavailable");
  }
  // Only the app's own pages may open it (Art. III.6).
  if (!live.allows(from)) return refuse(socket, "403 Forbidden");
  sockets.handleUpgrade(request, socket, head, (ws) => {
    const connection = live.connect(from, {
      send: (data) => {
        if (ws.readyState === ws.OPEN) ws.send(data);
      },
      close: () => ws.close(),
    });
    ws.on("message", (data, isBinary) => {
      if (!isBinary) connection.message(data.toString());
    });
    ws.on("close", () => connection.closed());
    ws.on("error", () => ws.terminate());
  });
});

server.listen(port, hostname, () => {
  console.log(`> Ready on http://${hostname}:${port}${dev ? " (development)" : ""}`);
});
