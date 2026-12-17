import type { Home } from "@/app/home";
import type { QueueEvent } from "@/domain/run/queue";

// The messages of the app's WebSocket (F53), which each tab opens once: the server pushes the
// selected profile's list of resumes and the events of the runs the tab follows. Pure, so both
// the server and the browser use it, and tested.

/** Where the socket is opened. `server.ts` hands this path to the socket and every other upgrade to Next.js. */
export const LIVE_PATH = "/api/live";

/** What the server sends. */
export type ServerMessage =
  /** The profile's list, at once when the socket opens, then each time it changes. */
  | { type: "home"; home: Home }
  /** No profile is selected, or the selected one is gone. */
  | { type: "no-profile" }
  /** An event of a followed run: what happened so far is replayed first. */
  | { type: "run"; runId: string; event: QueueEvent }
  /** A followed run ended: no more events come. */
  | { type: "run-end"; runId: string }
  /** The profile has no such run to follow. */
  | { type: "run-unknown"; runId: string };

/** What a tab sends: follow a run's events, or stop. */
export type ClientMessage = { type: "follow"; runId: string } | { type: "unfollow"; runId: string };

const RUN_ID = /^[0-9a-f-]{1,64}$/i;

function parse(data: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(data);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A tab's message, or null for anything else: the server ignores it. */
export function readClientMessage(data: string): ClientMessage | null {
  const value = parse(data);
  if (!value || (value.type !== "follow" && value.type !== "unfollow")) return null;
  if (typeof value.runId !== "string" || !RUN_ID.test(value.runId)) return null;
  return { type: value.type, runId: value.runId };
}

const SERVER_TYPES = new Set<string>(["home", "no-profile", "run", "run-end", "run-unknown"]);

/** The server's message, or null for anything else: the tab ignores it. The server is the app itself, so its fields are trusted. */
export function readServerMessage(data: string): ServerMessage | null {
  const value = parse(data);
  if (!value || typeof value.type !== "string" || !SERVER_TYPES.has(value.type)) return null;
  if (value.type === "home") return typeof value.home === "object" && value.home !== null ? (value as unknown as ServerMessage) : null;
  if (value.type === "no-profile") return { type: "no-profile" };
  if (typeof value.runId !== "string") return null;
  if (value.type === "run") return typeof value.event === "object" && value.event !== null ? (value as unknown as ServerMessage) : null;
  return value as unknown as ServerMessage;
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

/**
 * Whether a socket may open (Art. III.6): any website can open a WebSocket to localhost, and CORS
 * doesn't apply, so the page asking must be the app's own. Its `Origin` must be http on
 * 127.0.0.1 or localhost, on the port the request reached. The `Host` must be local too, which
 * also turns away a site that made its own name point at 127.0.0.1.
 */
export function allowedOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  let from: URL;
  let to: URL;
  try {
    from = new URL(origin);
    to = new URL(`http://${host}`);
  } catch {
    return false;
  }
  if (from.protocol !== "http:" || from.username || from.password || from.pathname !== "/") return false;
  if (!LOCAL_HOSTS.has(from.hostname) || !LOCAL_HOSTS.has(to.hostname)) return false;
  return from.port === to.port;
}

/** The value of a cookie in a `Cookie` header, or null. */
export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at === -1 || part.slice(0, at).trim() !== name) continue;
    const value = part.slice(at + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}
