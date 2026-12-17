import { allowedOrigin, readClientMessage, readCookie, type ServerMessage } from "@/app/live-protocol";
import { PROFILE_COOKIE } from "@/app/profiles";
import { profileRepository } from "@/composition/profiles";
import { runRegistry, watchHome } from "@/composition/runs";

// The app's side of each tab's WebSocket (F53). `server.ts` runs outside the Next.js bundle and
// can't import this module, so `src/instrumentation.ts` puts `live` on globalThis when the server
// starts, and `server.ts` hands it each socket. The shapes below are repeated in `server.ts`.

/** What `server.ts` passes of the request that opened the socket. */
export interface LiveRequest {
  origin?: string;
  host?: string;
  cookie?: string;
}

/** The socket, as `server.ts` passes it. */
export interface LiveSocket {
  send(data: string): void;
  close(): void;
}

/** What `server.ts` tells of an open socket. */
export interface LiveConnection {
  message(data: string): void;
  closed(): void;
}

export interface LiveHook {
  /** Whether a socket may open: only from the app's own pages (Art. III.6). */
  allows(request: LiveRequest): boolean;
  connect(request: LiveRequest, socket: LiveSocket): LiveConnection;
}

/** Where `server.ts` finds the hook. */
export const LIVE_HOOK = "resumeManagerLive";

export const live: LiveHook = {
  allows: (request) => allowedOrigin(request.origin, request.host),

  connect(request, socket) {
    const send = (message: ServerMessage) => socket.send(JSON.stringify(message));
    /** The runs this socket follows, and how to stop following each. */
    const follows = new Map<string, () => void>();
    let stopHome: (() => void) | null = null;
    let profile: string | null = null;
    let closed = false;

    // The profile is the one the cookie names, as for every request (Art. III.7). Switching it
    // in the app makes the tab open a new socket.
    const ready = (async () => {
      const { slugs } = await profileRepository().listProfiles();
      if (closed) return;
      const slug = readCookie(request.cookie, PROFILE_COOKIE);
      if (!slug || !slugs.includes(slug)) {
        send({ type: "no-profile" });
        return;
      }
      profile = slug;
      stopHome = watchHome(slug, (home) => send({ type: "home", home }));
    })().catch((error: unknown) => {
      console.error(error);
      socket.close();
    });

    function follow(slug: string, runId: string) {
      if (follows.has(runId)) return;
      let ended = false;
      const stop = runRegistry().follow(slug, runId, {
        event: (event) => send({ type: "run", runId, event }),
        close: () => {
          ended = true;
          follows.delete(runId);
          send({ type: "run-end", runId });
        },
      });
      if (stop === null) send({ type: "run-unknown", runId });
      else if (!ended) follows.set(runId, stop);
    }

    return {
      message(data) {
        const message = readClientMessage(data);
        if (!message) return;
        void ready.then(() => {
          if (closed || profile === null) return;
          if (message.type === "follow") {
            follow(profile, message.runId);
          } else {
            follows.get(message.runId)?.();
            follows.delete(message.runId);
          }
        });
      },

      closed() {
        closed = true;
        stopHome?.();
        for (const stop of follows.values()) stop();
        follows.clear();
      },
    };
  },
};
