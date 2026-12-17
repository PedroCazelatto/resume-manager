// Runs once when the server starts (Next.js calls `register`). It hands the WebSocket's handler
// to `server.ts`, which runs outside the Next.js bundle and can't import it (F53).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { live, LIVE_HOOK } = await import("@/app/live");
  (globalThis as Record<string, unknown>)[LIVE_HOOK] = live;
}
