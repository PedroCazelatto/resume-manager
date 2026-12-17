import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import { copyExampleProfile } from "@/adapters/fs/example-profile.testing";
import type { FetchedPosting } from "@/ports/job-fetcher";
import { runRegistry } from "@/composition/runs";
import { readServerMessage, type ServerMessage } from "./live-protocol";
import { live } from "./live";

// Each tab's socket, on a scratch copy of the fictional profile (Art. III.5). The model is never
// reached and nothing is fetched (Art. IX.2).
const app = vi.hoisted(() => ({ profilesDir: "" }));

vi.mock("@/composition/profiles", () => ({ profileRepository: () => createFsProfileRepository(app.profilesDir) }));
vi.mock("@/adapters/http/job-fetcher", () => ({
  createJobFetcher: () => ({ fetchPosting: () => new Promise<FetchedPosting>(() => {}) }),
}));
vi.mock("@/composition/llm", () => ({
  llmClient: () => {
    throw new Error("No model in these tests.");
  },
}));

const ORIGIN = { origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" };
const UNKNOWN_RUN = "0b6f7d2e-3c1a-4f7e-9a51-2d3c4b5a6f70";

/** A socket that keeps what the server sent it. */
function socket(cookie?: string) {
  const sent: ServerMessage[] = [];
  const close = vi.fn();
  const connection = live.connect({ ...ORIGIN, cookie }, { send: (data) => sent.push(readServerMessage(data)!), close });
  return { sent, close, connection };
}

/** Lets the profile's list be read and sent. */
const settle = () => vi.waitFor(() => new Promise((resolve) => setTimeout(resolve, 10)));

beforeEach(async () => {
  app.profilesDir = await mkdtemp(path.join(tmpdir(), "resume-live-"));
  await copyExampleProfile(path.join(app.profilesDir, "jane-doe"), { applications: true });
  delete (globalThis as { resumeRuns?: unknown }).resumeRuns;
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(app.profilesDir, { recursive: true, force: true });
});

describe("the app's side of each tab's WebSocket (F53)", () => {
  it("lets only the app's own pages open one (Art. III.6)", () => {
    expect(live.allows(ORIGIN)).toBe(true);
    expect(live.allows({ origin: "https://evil.example", host: "127.0.0.1:3000" })).toBe(false);
  });

  it("sends the selected profile's list at once", async () => {
    const { sent, connection } = socket("profile=jane-doe");
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    expect(sent[0]).toMatchObject({ type: "home", home: { runs: [], skills: [] } });
    expect(sent[0].type === "home" && sent[0].home.list.length).toBe(2);
    connection.closed();
  });

  it("says when no profile is selected, or the cookie names one that doesn't exist", async () => {
    const none = socket();
    const gone = socket("profile=nobody");
    await vi.waitFor(() => expect([...none.sent, ...gone.sent]).toEqual([{ type: "no-profile" }, { type: "no-profile" }]));
  });

  it("pushes the list again when a run is queued, and nothing once the socket closed", async () => {
    const { sent, connection } = socket("profile=jane-doe");
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    runRegistry().enqueue("jane-doe", "new", { start: { posting: "Globex is hiring.", url: "https://jobs.example.com/1" } });
    await vi.waitFor(() => expect(sent.some((message) => message.type === "home" && message.home.runs.length === 1)).toBe(true));

    connection.closed();
    const count = sent.length;
    runRegistry().enqueue("jane-doe", "new", { start: { posting: "Initech is hiring.", url: "https://jobs.example.com/2" } });
    await settle();
    expect(sent).toHaveLength(count);
  });

  it("replays a followed run's events, then says it ended", async () => {
    const runId = runRegistry().enqueue("jane-doe", "new", { start: { posting: "Globex is hiring.", url: "https://jobs.example.com/1" } });
    // A pasted posting's run needs the application folder the app makes first: without it, it fails.
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0].status).toBe("failed"));
    const { sent, connection } = socket("profile=jane-doe");

    connection.message(JSON.stringify({ type: "follow", runId }));

    await vi.waitFor(() => expect(sent).toContainEqual({ type: "run-end", runId }));
    const runMessages = sent.filter((message) => message.type !== "home");
    expect(runMessages.at(-1)).toEqual({ type: "run-end", runId });
    const events = runMessages.flatMap((message) => (message.type === "run" ? [message.event.type] : []));
    expect(events).toContain("error");
    expect(events).toContain("ended");
    connection.closed();
  });

  it("says when the profile has no such run, and ignores messages it can't read", async () => {
    const { sent, connection } = socket("profile=jane-doe");
    connection.message("hello");
    connection.message(JSON.stringify({ type: "follow", runId: UNKNOWN_RUN }));

    await vi.waitFor(() => expect(sent).toContainEqual({ type: "run-unknown", runId: UNKNOWN_RUN }));
    expect(sent.filter((message) => message.type.startsWith("run"))).toHaveLength(1);
    connection.closed();
  });

  it("never follows another profile's run (Art. III.7)", async () => {
    const runId = runRegistry().enqueue("john-roe", "new", { start: { posting: "Globex is hiring.", url: "https://jobs.example.com/1" } });
    const { sent, connection } = socket("profile=jane-doe");

    connection.message(JSON.stringify({ type: "follow", runId }));

    await vi.waitFor(() => expect(sent).toContainEqual({ type: "run-unknown", runId }));
    connection.closed();
  });
});
