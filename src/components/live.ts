import type { Home } from "@/app/home";
import { LIVE_PATH, readServerMessage, type ClientMessage } from "@/app/live-protocol";
import type { QueueEvent } from "@/domain/run/queue";

// The tab's one WebSocket to the app (F53). It carries the selected profile's list of resumes,
// pushed each time it changes, and the events of the runs this tab's pages follow. Nothing
// polls. When the socket drops (the app restarted, the computer slept), it opens again after
// 2 seconds and follows the same runs again, whose events are then replayed from the start.

const RECONNECT_MS = 2000;

/** What a page sees after the app restarted and forgot the run it followed (runs live in memory, Art. IV.1). */
export const LOST_CONNECTION = "Lost the connection to the app while the run was in progress.";

type HomeState = Home | "no-profile";

interface Follower {
  event(event: QueueEvent): void;
  end(): void;
  unknown(): void;
  /** The socket opened again: the run's events are about to be replayed from the start. */
  restart(): void;
}

let socket: WebSocket | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let latest: HomeState | null = null;
const homeListeners = new Set<(home: HomeState) => void>();
/**
 * The runs followed: their followers, the events received so far (a follower that joins later
 * gets them first), and whether their follow went out on an earlier socket.
 */
const followed = new Map<string, { followers: Set<Follower>; events: QueueEvent[]; sentBefore: boolean }>();

function send(message: ClientMessage) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function receive(data: string) {
  const message = readServerMessage(data);
  if (!message) return;
  if (message.type === "home" || message.type === "no-profile") {
    latest = message.type === "home" ? message.home : "no-profile";
    for (const listener of homeListeners) listener(latest);
    return;
  }
  const run = followed.get(message.runId);
  if (!run) return;
  if (message.type === "run") run.events.push(message.event);
  for (const follower of [...run.followers]) {
    if (message.type === "run") follower.event(message.event);
    else if (message.type === "run-end") follower.end();
    else follower.unknown();
  }
  if (message.type !== "run") followed.delete(message.runId);
}

function open() {
  if (socket || retry || typeof window === "undefined") return;
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}${LIVE_PATH}`);
  socket = ws;
  ws.onopen = () => {
    for (const [runId, run] of followed) {
      run.events = [];
      if (run.sentBefore) for (const follower of run.followers) follower.restart();
      run.sentBefore = true;
      send({ type: "follow", runId });
    }
  };
  ws.onmessage = (message) => {
    if (typeof message.data === "string") receive(message.data);
  };
  ws.onclose = () => {
    // A socket closed on purpose, for a new profile, was replaced already.
    if (socket !== ws) return;
    socket = null;
    retry = setTimeout(() => {
      retry = null;
      open();
    }, RECONNECT_MS);
  };
}

/**
 * Calls `listener` with the selected profile's list each time it changes, and at once with the
 * latest one. Returns how to stop. The socket opens with the first listener.
 */
export function subscribeHome(listener: (home: HomeState) => void): () => void {
  homeListeners.add(listener);
  if (latest !== null) listener(latest);
  open();
  return () => {
    homeListeners.delete(listener);
  };
}

/**
 * The selected profile changed: its cookie names the new one, so a new socket is opened, and the
 * old profile's list is forgotten (Art. III.7).
 */
export function reconnect() {
  latest = null;
  const old = socket;
  socket = null;
  if (retry) clearTimeout(retry);
  retry = null;
  old?.close();
  for (const run of followed.values()) run.sentBefore = true;
  open();
}

function follow(runId: string, follower: Follower): () => void {
  const run = followed.get(runId) ?? { followers: new Set<Follower>(), events: [], sentBefore: false };
  const first = run.followers.size === 0;
  for (const event of run.events) follower.event(event);
  run.followers.add(follower);
  followed.set(runId, run);
  if (first && socket?.readyState === WebSocket.OPEN) {
    run.sentBefore = true;
    send({ type: "follow", runId });
  }
  open();
  return () => {
    run.followers.delete(follower);
    if (run.followers.size > 0 || followed.get(runId) !== run) return;
    followed.delete(runId);
    send({ type: "unfollow", runId });
  };
}

/**
 * A run's events: those so far, replayed, then the new ones until it ends. `restart` is called
 * when the socket opened again and the events are about to be replayed, so the page starts over.
 * Throws when the profile has no such run. Stops when `signal` is aborted.
 */
export async function* runEvents(runId: string, options: { signal?: AbortSignal; restart: () => void }): AsyncGenerator<QueueEvent> {
  const queue: QueueEvent[] = [];
  let done = false;
  let restarted = false;
  let failure: string | null = null;
  let wake: (() => void) | null = null;
  const notify = () => {
    wake?.();
    wake = null;
  };
  const stop = follow(runId, {
    event: (event) => {
      queue.push(event);
      notify();
    },
    end: () => {
      done = true;
      notify();
    },
    unknown: () => {
      // After the app restarted, the run is gone with its memory.
      failure = restarted ? LOST_CONNECTION : "Unknown run.";
      done = true;
      notify();
    },
    restart: () => {
      restarted = true;
      queue.length = 0;
      options.restart();
    },
  });
  const abort = () => {
    done = true;
    notify();
  };
  options.signal?.addEventListener("abort", abort);
  try {
    for (;;) {
      while (queue.length > 0 && !options.signal?.aborted) yield queue.shift()!;
      if (done || options.signal?.aborted) break;
      await new Promise<void>((resolve) => (wake = resolve));
    }
    if (failure !== null && !options.signal?.aborted) throw new Error(failure);
  } finally {
    stop();
    options.signal?.removeEventListener("abort", abort);
  }
}
