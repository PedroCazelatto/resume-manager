import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { LlmError, type LlmClient } from "@/ports/llm-client";
import type { FetchedPosting } from "@/ports/job-fetcher";
import { waitingToFetch, type QueueEvent } from "@/domain/run/queue";
import { stepSeconds, totalSeconds } from "@/domain/run/timing";
import type { PostingStart } from "@/domain/posting/start";
import { createRunRegistry, FOLDER_FAILED, type AppRun, type ExecuteRun, type RunFolders, type RunRegistry, type RunRequest } from "./registry";

const POSTING = "Globex is hiring a Backend Engineer.";
const PASTED_LINK = "https://jobs.example.com/pasted";
const posting = (text = POSTING): RunRequest => ({ start: { posting: text, url: PASTED_LINK } });
const ID = "2026-11-10-globex-backend-engineer";

/** Lets each run be ended by hand, in any order. */
function manualRuns() {
  const started: AppRun[] = [];
  const ends = new Map<string, { resolve: () => void; reject: (error: Error) => void }>();
  const sends = new Map<string, Parameters<ExecuteRun>[1]>();
  const signals = new Map<string, AbortSignal>();
  const execute: ExecuteRun = (run, send, signal) => {
    started.push(run);
    sends.set(run.runId, send);
    signals.set(run.runId, signal);
    return new Promise((resolve, reject) => ends.set(run.runId, { resolve, reject }));
  };
  return { execute, started, ends, sends, signals };
}

/** Follows a run and resolves with every event it got, once the stream closes. */
function followed(registry: RunRegistry, profile: string, runId: string): Promise<QueueEvent[]> {
  return new Promise((resolve, reject) => {
    const events: QueueEvent[] = [];
    const stop = registry.follow(profile, runId, { event: (e) => events.push(e), close: () => resolve(events) });
    if (!stop) reject(new Error("unknown run"));
  });
}

/** A run whose model call hangs until the run's signal aborts it, like the Ollama client's. */
const untilCancelled: ExecuteRun = (_run, send, signal) =>
  new Promise((_, reject) => {
    send({ type: "step", step: "analyse", status: "running" });
    signal.addEventListener("abort", () => reject(new LlmError("cancelled", "The run was cancelled.")));
  });

/** Every run of these tests started at this moment. */
const STARTED = Date.UTC(2026, 10, 16, 10, 0, 0);
const STARTED_EVENT: QueueEvent = { type: "started", at: STARTED };

const statuses = (registry: RunRegistry, profile = "jane-doe") => registry.list(profile).map((run) => run.status);

describe("run registry", () => {
  afterEach(() => vi.restoreAllMocks());

  it("runs the first run and keeps the second waiting until the first ends", async () => {
    const { execute, started, ends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);

    const first = registry.enqueue("jane-doe", "new", posting());
    const second = registry.enqueue("jane-doe", "retry", { start: { id: ID } });

    expect(registry.list("jane-doe")).toEqual([
      {
        runId: first,
        kind: "new",
        status: "running",
        startedAt: STARTED,
        steps: [],
        warnings: {},
        retryable: false,
        url: PASTED_LINK,
        source: "jobs.example.com",
        fetchFailed: false,
        archivable: false,
        stop: "cancel",
      },
      {
        runId: second,
        kind: "retry",
        status: "queued",
        applicationId: ID,
        steps: [],
        warnings: {},
        retryable: false,
        fetchFailed: false,
        archivable: false,
        stop: "cancel",
      },
    ]);
    expect(started.map((run) => run.runId)).toEqual([first]);

    const ended = followed(registry, "jane-doe", first);
    ends.get(first)!.resolve();
    await ended;

    expect(started.map((run) => run.runId)).toEqual([first, second]);
    expect(registry.list("jane-doe").map((run) => [run.runId, run.status])).toEqual([
      [second, "running"],
      [first, "done"],
    ]);
  });

  it("never sends the model two calls at the same time, across profiles", async () => {
    let active = 0;
    let most = 0;
    let calls = 0;
    const llm: LlmClient = {
      model: "fake-model",
      contextTokens: 1_000_000,
      async generate(request) {
        calls += 1;
        active += 1;
        most = Math.max(most, active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        active -= 1;
        return request.schema.parse({});
      },
    };
    const request = { system: "", prompt: "", schema: z.object({}), temperature: 0 };
    // Every run calls the model three times, like the pipeline's steps.
    const registry = createRunRegistry(async () => {
      for (let step = 0; step < 3; step++) await llm.generate(request);
    });

    const runs = [
      ["jane-doe", registry.enqueue("jane-doe", "new", posting())],
      ["john-roe", registry.enqueue("john-roe", "new", posting())],
      ["jane-doe", registry.enqueue("jane-doe", "verify", { start: { id: ID } })],
      ["john-roe", registry.enqueue("john-roe", "retry", { start: { id: ID } })],
    ];
    await Promise.all(runs.map(([profile, runId]) => followed(registry, profile, runId)));

    expect(calls).toBe(12);
    expect(most).toBe(1);
    expect([...statuses(registry), ...statuses(registry, "john-roe")]).toEqual(["done", "done", "done", "done"]);
  });

  it("replays a run's events to a stream opened at any time, then follows", async () => {
    const { execute, ends, sends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    const blocker = registry.enqueue("jane-doe", "new", posting());
    const runId = registry.enqueue("jane-doe", "new", posting());

    const fromTheQueue = followed(registry, "jane-doe", runId);
    ends.get(blocker)!.resolve();
    await followed(registry, "jane-doe", blocker);
    const send = sends.get(runId)!;
    send({ type: "step", step: "analyse", status: "running" });
    send({ type: "progress", step: "analyse", phase: "thinking", tokens: 5 });
    send({ type: "progress", step: "analyse", phase: "thinking", tokens: 9 });
    const fromTheMiddle = followed(registry, "jane-doe", runId);
    send({ type: "step", step: "analyse", status: "done" });
    send({ type: "saved", id: ID });
    send({ type: "done", id: ID });
    ends.get(runId)!.resolve();

    // Each step is stamped with the registry's clock, and the run's end is told (F59).
    const replayed: QueueEvent[] = [
      STARTED_EVENT,
      { type: "step", step: "analyse", status: "running", at: STARTED },
      { type: "progress", step: "analyse", phase: "thinking", tokens: 9 },
      { type: "step", step: "analyse", status: "done", at: STARTED },
      { type: "saved", id: ID },
      { type: "done", id: ID },
      { type: "ended", at: STARTED },
    ];
    // Whoever was following got every progress event; a replay only has the latest.
    expect(await fromTheQueue).toEqual([
      // Told once, to the page that started following before the run did.
      { type: "waiting" },
      ...replayed.slice(0, 2),
      { type: "progress", step: "analyse", phase: "thinking", tokens: 5 },
      ...replayed.slice(2),
    ]);
    expect(await fromTheMiddle).toEqual(replayed);
    expect(await followed(registry, "jane-doe", runId)).toEqual(replayed);
    expect(await followed(registry, "jane-doe", runId)).toEqual(replayed);
    expect(registry.list("jane-doe")[0]).toMatchObject({ runId, status: "done", applicationId: ID });
  });

  it("tells when a run started, in the list and to a stream opened later, so a reloaded page counts from there (F39)", async () => {
    const { execute, ends, sends } = manualRuns();
    let clock = STARTED;
    const registry = createRunRegistry(execute, undefined, () => clock);
    const first = registry.enqueue("jane-doe", "new", posting());
    const second = registry.enqueue("jane-doe", "new", posting());
    sends.get(first)!({ type: "step", step: "analyse", status: "running" });
    sends.get(first)!({ type: "progress", step: "analyse", phase: "writing", tokens: 120 });

    // The page is opened two minutes into the first run; the second one is still waiting.
    clock = STARTED + 120_000;
    expect(registry.list("jane-doe").map((run) => [run.runId, run.startedAt])).toEqual([
      [first, STARTED],
      [second, undefined],
    ]);
    expect(registry.list("jane-doe")[0].steps).toEqual([{ step: "analyse", status: "running", startedAt: STARTED }]);
    const late: QueueEvent[] = [];
    registry.follow("jane-doe", first, { event: (e) => late.push(e), close: () => {} });
    expect(late).toEqual([
      { type: "started", at: STARTED },
      { type: "step", step: "analyse", status: "running", at: STARTED },
      { type: "progress", step: "analyse", phase: "writing", tokens: 120 },
    ]);

    // The second run starts when its turn comes, not when it was queued, and keeps that time after it ends.
    ends.get(first)!.resolve();
    await followed(registry, "jane-doe", first);
    ends.get(second)!.resolve();
    expect((await followed(registry, "jane-doe", second))[0]).toEqual({ type: "started", at: STARTED + 120_000 });
    expect(registry.list("jane-doe").map((run) => [run.runId, run.startedAt])).toEqual([
      [second, STARTED + 120_000],
      [first, STARTED],
    ]);
  });

  it("stops sending events to a stream that was closed", async () => {
    const { execute, sends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    const runId = registry.enqueue("jane-doe", "new", posting());
    const events: QueueEvent[] = [];

    const stop = registry.follow("jane-doe", runId, { event: (e) => events.push(e), close: () => {} });
    stop!();
    sends.get(runId)!({ type: "step", step: "analyse", status: "running" });

    expect(events).toEqual([STARTED_EVENT]);
  });

  it("ends a failed run with its error and starts the next one", async () => {
    const { execute, started, ends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    const first = registry.enqueue("jane-doe", "new", posting());
    const second = registry.enqueue("jane-doe", "new", posting());

    const events = followed(registry, "jane-doe", first);
    ends.get(first)!.reject(new Error("Can't reach Ollama."));

    expect(await events).toEqual([STARTED_EVENT, { type: "ended", at: STARTED }, { type: "error", message: "Can't reach Ollama." }]);
    expect(registry.list("jane-doe")).toMatchObject([
      { runId: second, status: "running" },
      { runId: first, status: "failed", error: "Can't reach Ollama." },
    ]);
    expect(started).toHaveLength(2);
  });

  it("never shows, streams or removes another profile's run (Art. III.7)", () => {
    const { execute } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    registry.enqueue("jane-doe", "new", posting());
    const waiting = registry.enqueue("jane-doe", "new", posting());

    expect(registry.list("john-roe")).toEqual([]);
    expect(registry.follow("john-roe", waiting, { event: () => {}, close: () => {} })).toBeNull();
    expect(registry.remove("john-roe", waiting)).toBe("unknown");
    expect(statuses(registry)).toEqual(["running", "queued"]);
  });

  it("cancels a waiting run, which stays listed as cancelled with Try again and never starts (F48)", async () => {
    const { execute, started, ends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    const first = registry.enqueue("jane-doe", "new", posting());
    const second = registry.enqueue("jane-doe", "new", posting());
    const third = registry.enqueue("jane-doe", "new", posting());
    const events = followed(registry, "jane-doe", second);

    expect(registry.remove("jane-doe", second)).toBe("cancelled");

    // Cancelling is not an error, and the page that follows the run is told at once.
    expect(await events).toEqual([{ type: "waiting" }, { type: "cancelled" }]);
    expect(registry.list("jane-doe").map((run) => [run.runId, run.status, run.retryable])).toEqual([
      [first, "running", false],
      [third, "queued", false],
      [second, "cancelled", true],
    ]);
    expect(registry.list("jane-doe")[2].error).toBeUndefined();
    expect(registry.remove("jane-doe", second)).toBe("ended");

    const ended = followed(registry, "jane-doe", first);
    ends.get(first)!.resolve();
    await ended;
    expect(started.map((run) => run.runId)).toEqual([first, third]);

    // "Try again" starts its posting again.
    const again = registry.retry("jane-doe", second);
    if (typeof again === "string") throw new Error(again);
    expect(registry.list("jane-doe").find((run) => run.runId === again.runId)).toMatchObject({ status: "queued" });
    const thirdEnded = followed(registry, "jane-doe", third);
    ends.get(third)!.resolve();
    await thirdEnded;
    expect(started.at(-1)).toMatchObject({ runId: again.runId, input: { start: { posting: POSTING } } });
  });

  it("keeps the application of a waiting \"Try again\" or \"Verify again\" that was cancelled, so its page tries again", () => {
    const { execute } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    registry.enqueue("jane-doe", "new", posting());
    const retry = registry.enqueue("jane-doe", "retry", { start: { id: ID } });
    const verify = registry.enqueue("jane-doe", "verify", { start: { id: ID } });

    expect([registry.remove("jane-doe", retry), registry.remove("jane-doe", verify)]).toEqual(["cancelled", "cancelled"]);

    expect(registry.list("jane-doe").slice(1)).toMatchObject([
      { runId: verify, status: "cancelled", applicationId: ID, retryable: false },
      { runId: retry, status: "cancelled", applicationId: ID, retryable: false },
    ]);
  });

  it("doesn't remove a run that has ended or that it doesn't know", async () => {
    const { execute, ends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    const runId = registry.enqueue("jane-doe", "new", posting());

    const ended = followed(registry, "jane-doe", runId);
    ends.get(runId)!.resolve();
    await ended;
    expect(registry.remove("jane-doe", runId)).toBe("ended");
    expect(registry.remove("jane-doe", "no-such-run")).toBe("unknown");
    expect(statuses(registry)).toEqual(["done"]);
  });

  describe("watching changes (F53)", () => {
    it("tells its watchers of every change of the runs, of any profile, until they stop", async () => {
      const { execute, sends, ends } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const watcher = vi.fn();
      const stop = registry.watch(watcher);

      const runId = registry.enqueue("jane-doe", "new", posting());
      expect(watcher).toHaveBeenCalled();

      watcher.mockClear();
      sends.get(runId)!({ type: "step", step: "analyse", status: "running" });
      expect(watcher).toHaveBeenCalled();

      watcher.mockClear();
      registry.enqueue("john-roe", "new", posting());
      expect(watcher).toHaveBeenCalled();

      stop();
      watcher.mockClear();
      ends.get(runId)!.resolve();
      await vi.waitFor(() => expect(statuses(registry)).toEqual(["done"]));
      expect(watcher).not.toHaveBeenCalled();
    });

    it("doesn't change what the list shows when the model only sends tokens", () => {
      const { execute, sends } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const runId = registry.enqueue("jane-doe", "new", posting());
      sends.get(runId)!({ type: "step", step: "analyse", status: "running" });
      const before = JSON.stringify(registry.list("jane-doe"));

      sends.get(runId)!({ type: "progress", step: "analyse", phase: "writing", tokens: 120 });

      expect(JSON.stringify(registry.list("jane-doe"))).toBe(before);
    });
  });

  describe("skill runs (F63)", () => {
    it("wait their turn behind a resume, aren't listed with the resumes, and leave the skill list once done", async () => {
      const { execute, ends, started } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const resume = registry.enqueue("jane-doe", "new", posting());
      const skill = registry.enqueue("jane-doe", "skill", { start: { skill: "Kubernetes" } });

      expect(registry.skillRuns("jane-doe")).toEqual([{ runId: skill, skill: "Kubernetes", status: "queued" }]);
      expect(registry.list("jane-doe").map((run) => run.runId)).toEqual([resume]);
      expect(registry.skillRuns("john-doe")).toEqual([]);

      ends.get(resume)!.resolve();
      await followed(registry, "jane-doe", resume);
      expect(started.map((run) => run.runId)).toEqual([resume, skill]);
      expect(registry.skillRuns("jane-doe")).toMatchObject([{ status: "running" }]);

      ends.get(skill)!.resolve();
      await followed(registry, "jane-doe", skill);
      expect(registry.skillRuns("jane-doe")).toEqual([]);
      expect(registry.list("jane-doe").map((run) => run.runId)).toEqual([resume]);
    });

    it("are tried again only when they failed, and a resume run isn't tried again this way", async () => {
      const { execute, ends } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const skill = registry.enqueue("jane-doe", "skill", { start: { skill: "Kubernetes" } });
      expect(registry.retrySkill("jane-doe", skill)).toBe("refused");

      ends.get(skill)!.reject(new Error("Can't reach Ollama."));
      await followed(registry, "jane-doe", skill);
      const resume = registry.enqueue("jane-doe", "new", posting());

      expect(registry.retrySkill("jane-doe", resume)).toBe("unknown");
      expect(registry.retrySkill("jane-doe", skill)).toEqual({ runId: expect.any(String) });
    });
  });

  describe("step times (F59)", () => {
    const at = (seconds: number) => STARTED + seconds * 1000;

    it("times each step with the registry's clock, and leaves the wait in the queue out of the total", async () => {
      const { execute, ends, sends } = manualRuns();
      let clock = at(0);
      const registry = createRunRegistry(execute, undefined, () => clock);
      const first = registry.enqueue("jane-doe", "new", posting());
      const second = registry.enqueue("jane-doe", "new", posting());
      // The second waits 30 s in the queue while the first runs.
      clock = at(30);
      ends.get(first)!.resolve();
      await followed(registry, "jane-doe", first);

      const send = sends.get(second)!;
      send({ type: "step", step: "analyse", status: "running" });
      clock = at(78);
      send({ type: "step", step: "analyse", status: "done" });
      send({ type: "step", step: "tailor", status: "running" });
      clock = at(90);

      const running = registry.list("jane-doe").find((run) => run.runId === second)!;
      expect(running.steps).toEqual([
        { step: "analyse", status: "done", startedAt: at(30), endedAt: at(78) },
        { step: "tailor", status: "running", startedAt: at(78) },
      ]);
      // While it works, the running step and the total count until now.
      expect(totalSeconds(running.steps, at(90))).toBe(60);

      clock = at(150);
      send({ type: "step", step: "tailor", status: "done" });
      ends.get(second)!.resolve();
      await followed(registry, "jane-doe", second);
      const done = registry.list("jane-doe").find((run) => run.runId === second)!;
      expect(done.steps.map((state) => stepSeconds(state, at(9999)))).toEqual([48, 72]);
      // Once it ended, the total stays.
      expect(totalSeconds(done.steps, at(9999))).toBe(120);
    });

    it("keeps the time a failed step ran until the run ended, and tells the end to its followers", async () => {
      const { execute, ends, sends } = manualRuns();
      let clock = at(0);
      const registry = createRunRegistry(execute, undefined, () => clock);
      const runId = registry.enqueue("jane-doe", "new", posting());
      const events = followed(registry, "jane-doe", runId);
      sends.get(runId)!({ type: "step", step: "analyse", status: "running" });
      clock = at(25);
      ends.get(runId)!.reject(new Error("Can't reach Ollama."));

      expect(await events).toContainEqual({ type: "ended", at: at(25) });
      const [failed] = registry.list("jane-doe");
      expect(failed.steps).toEqual([{ step: "analyse", status: "running", startedAt: at(0), endedAt: at(25) }]);
      expect(totalSeconds(failed.steps, at(9999))).toBe(25);
    });

    it("keeps the time a cancelled step ran until it was cancelled", async () => {
      let clock = at(0);
      const registry = createRunRegistry(untilCancelled, undefined, () => clock);
      const runId = registry.enqueue("jane-doe", "new", posting());
      const events = followed(registry, "jane-doe", runId);
      clock = at(12);
      registry.remove("jane-doe", runId);
      await events;

      const [cancelled] = registry.list("jane-doe");
      expect(cancelled.status).toBe("cancelled");
      expect(cancelled.steps).toEqual([{ step: "analyse", status: "running", startedAt: at(0), endedAt: at(12) }]);
      expect(totalSeconds(cancelled.steps, at(9999))).toBe(12);
    });

    it("gives a \"Try again\" a new total, with no time on the steps it skips", async () => {
      const { execute, ends, sends } = manualRuns();
      let clock = at(0);
      const registry = createRunRegistry(execute, undefined, () => clock);
      const runId = registry.enqueue("jane-doe", "retry", { start: { id: ID }, applicationId: ID });
      const send = sends.get(runId)!;
      // The analysis is saved already, so the pipeline only tells it as done.
      send({ type: "step", step: "analyse", status: "done" });
      send({ type: "step", step: "save", status: "done" });
      send({ type: "step", step: "tailor", status: "running" });
      clock = at(40);
      send({ type: "step", step: "tailor", status: "done" });
      ends.get(runId)!.resolve();
      await followed(registry, "jane-doe", runId);

      const [retried] = registry.list("jane-doe");
      expect(retried.steps.map((state) => stepSeconds(state, at(9999)))).toEqual([null, null, 40]);
      expect(totalSeconds(retried.steps, at(9999))).toBe(40);
    });
  });

  describe("cancelling the running run (F32)", () => {
    it("aborts the run's signal, ends it as cancelled and starts the next one", async () => {
      const started: string[] = [];
      const registry = createRunRegistry((run, send, signal) => {
        started.push(run.runId);
        return untilCancelled(run, send, signal);
      }, undefined, () => STARTED);
      const first = registry.enqueue("jane-doe", "new", posting());
      const second = registry.enqueue("jane-doe", "new", posting());
      const events = followed(registry, "jane-doe", first);

      expect(registry.remove("jane-doe", first)).toBe("cancelling");

      // Cancelling is not an error: no error event, no error in the list.
      expect(await events).toEqual([
        STARTED_EVENT,
        { type: "step", step: "analyse", status: "running", at: STARTED },
        { type: "ended", at: STARTED },
        { type: "cancelled" },
      ]);
      expect(registry.list("jane-doe")).toMatchObject([
        { runId: second, status: "running" },
        { runId: first, status: "cancelled", error: undefined },
      ]);
      expect(started).toEqual([first, second]);
      expect(await followed(registry, "jane-doe", first)).toContainEqual({ type: "cancelled" });
      expect(registry.remove("jane-doe", first)).toBe("ended");
    });

    it("keeps the next run waiting until the cancelled one has really stopped", async () => {
      const { execute, started, ends, signals } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const first = registry.enqueue("jane-doe", "new", posting());
      registry.enqueue("jane-doe", "new", posting());

      expect(registry.remove("jane-doe", first)).toBe("cancelling");
      expect(signals.get(first)!.aborted).toBe(true);
      expect(statuses(registry)).toEqual(["running", "queued"]);
      expect(started).toHaveLength(1);

      const ended = followed(registry, "jane-doe", first);
      ends.get(first)!.reject(new LlmError("cancelled", "The run was cancelled."));
      await ended;
      expect(statuses(registry)).toEqual(["running", "cancelled"]);
      expect(started).toHaveLength(2);
    });

    it("keeps the application of a cancelled run, so it can be tried again", async () => {
      const registry = createRunRegistry((run, send, signal) => {
        send({ type: "saved", id: ID });
        return untilCancelled(run, send, signal);
      });
      const runId = registry.enqueue("jane-doe", "new", posting());
      const events = followed(registry, "jane-doe", runId);

      registry.remove("jane-doe", runId);
      await events;

      expect(registry.list("jane-doe")).toMatchObject([{ runId, status: "cancelled", applicationId: ID }]);
    });

    it("finishes a run that got to its end although it was cancelled", async () => {
      const { execute, ends } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const runId = registry.enqueue("jane-doe", "new", posting());
      const ended = followed(registry, "jane-doe", runId);

      registry.remove("jane-doe", runId);
      ends.get(runId)!.resolve();
      await ended;

      expect(statuses(registry)).toEqual(["done"]);
    });

    it("doesn't cancel another profile's run (Art. III.7)", () => {
      const { execute, signals } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const runId = registry.enqueue("jane-doe", "new", posting());

      expect(registry.remove("john-roe", runId)).toBe("unknown");
      expect(signals.get(runId)!.aborted).toBe(false);
      expect(statuses(registry)).toEqual(["running"]);
    });
  });

  it("keeps the steps and the context warning of a run that ended, for as long as it is listed", async () => {
    const { execute, ends, sends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    const warning = "This step's prompt is about 8193 tokens.";
    const steps = [
      { step: "analyse", status: "done" },
      { step: "save", status: "running" },
    ];

    for (const end of ["resolve", "reject"] as const) {
      const runId = registry.enqueue("jane-doe", "new", posting());
      const ended = followed(registry, "jane-doe", runId);
      const send = sends.get(runId)!;
      send({ type: "step", step: "analyse", status: "running" });
      send({ type: "warning", step: "analyse", message: warning });
      send({ type: "step", step: "analyse", status: "done" });
      send({ type: "step", step: "save", status: "running" });
      expect(registry.list("jane-doe")[0]).toMatchObject({ runId, status: "running", steps, warnings: { analyse: warning } });

      ends.get(runId)![end](new Error("The model took too long."));
      await ended;
      expect(registry.list("jane-doe")[0]).toMatchObject({
        runId,
        status: end === "resolve" ? "done" : "failed",
        steps,
        warnings: { analyse: warning },
      });
    }
  });

  describe("trying a run without an application again (F19)", () => {
    /** A new run that failed before its application was saved. */
    async function failedRun() {
      const runs = manualRuns();
      const registry = createRunRegistry(runs.execute, undefined, () => STARTED);
      const runId = registry.enqueue("jane-doe", "new", { start: { posting: POSTING, url: PASTED_LINK } });
      const ended = followed(registry, "jane-doe", runId);
      runs.ends.get(runId)!.reject(new Error("Can't reach Ollama."));
      await ended;
      return { ...runs, registry, runId };
    }

    it("queues a new run with the same posting", async () => {
      const { registry, runId, started } = await failedRun();
      expect(registry.list("jane-doe")).toMatchObject([{ runId, status: "failed", retryable: true }]);

      const again = registry.retry("jane-doe", runId);

      if (typeof again === "string") throw new Error(again);
      expect(again.runId).not.toBe(runId);
      expect(registry.list("jane-doe")).toMatchObject([
        { runId: again.runId, kind: "new", status: "running", retryable: false },
        // Used once: the new run stands for it while it is listed.
        { runId, status: "failed", retryable: false },
      ]);
      expect(registry.retry("jane-doe", runId)).toBe("refused");
      expect(started[1]).toMatchObject({ runId: again.runId, input: { start: { posting: POSTING } } });
      // The posting stays on the server (Art. III.4).
      expect(JSON.stringify(registry.list("jane-doe"))).not.toContain(POSTING);
    });

    it("tries a run again that was cancelled in its first step", async () => {
      const registry = createRunRegistry(untilCancelled, undefined, () => STARTED);
      const runId = registry.enqueue("jane-doe", "new", posting());
      const events = followed(registry, "jane-doe", runId);
      registry.remove("jane-doe", runId);
      await events;

      expect(registry.list("jane-doe")).toMatchObject([{ runId, status: "cancelled", retryable: true }]);
      expect(registry.retry("jane-doe", runId)).toEqual({ runId: expect.any(String) });
      expect(statuses(registry)).toEqual(["running", "cancelled"]);
    });

    it("refuses a run that has an application, is still waiting or running, or finished", async () => {
      const { execute, ends, sends } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const saved = registry.enqueue("jane-doe", "new", posting());
      const finished = registry.enqueue("jane-doe", "new", posting());
      const running = registry.enqueue("jane-doe", "new", posting());
      const waiting = registry.enqueue("jane-doe", "new", posting());

      let ended = followed(registry, "jane-doe", saved);
      sends.get(saved)!({ type: "saved", id: ID });
      ends.get(saved)!.reject(new Error("The model took too long."));
      await ended;
      ended = followed(registry, "jane-doe", finished);
      ends.get(finished)!.resolve();
      await ended;

      for (const runId of [saved, finished, running, waiting]) expect(registry.retry("jane-doe", runId)).toBe("refused");
      expect(registry.retry("jane-doe", "no-such-run")).toBe("unknown");
      expect(registry.list("jane-doe").map((run) => run.retryable)).toEqual([false, false, false, false]);
    });

    it("never tries another profile's run again (Art. III.7)", async () => {
      const { registry, runId } = await failedRun();

      expect(registry.retry("john-roe", runId)).toBe("unknown");
      expect(registry.list("john-roe")).toEqual([]);
      expect(statuses(registry)).toEqual(["failed"]);
    });

    it("logs nothing (Art. III.4)", async () => {
      const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
        vi.spyOn(console, method).mockImplementation(() => {}),
      );
      const { registry, runId } = await failedRun();

      registry.retry("jane-doe", runId);

      for (const log of logs) expect(log).not.toHaveBeenCalled();
    });
  });

  describe("a run started from a link (F10)", () => {
    const LINK = "https://jobs.example.com/backend-engineer";
    const PAGE = "https://jobs.example.com/backend-engineer?from=redirect";
    const link = (url = LINK): RunRequest => ({ start: { url } });
    const fetched: FetchedPosting = { ok: true, text: POSTING, url: PAGE, details: {} };
    const refused: FetchedPosting = { ok: false, reason: "The page answered 403." };

    /** Lets each fetch be answered by hand. */
    function manualFetches() {
      const asked: string[] = [];
      const answers = new Map<string, (result: FetchedPosting) => void>();
      const signals = new Map<string, AbortSignal>();
      const fetchPosting = (url: string, signal?: AbortSignal) => {
        asked.push(url);
        if (signal) signals.set(url, signal);
        return new Promise<FetchedPosting>((resolve) => answers.set(url, resolve));
      };
      return { fetchPosting, asked, answers, signals };
    }

    /** Lets the registry act on an answered fetch. */
    const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

    it("fetches the posting at once, while another run is using the model", async () => {
      const { execute, started } = manualRuns();
      const { fetchPosting, asked, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting, () => STARTED);
      const busy = registry.enqueue("jane-doe", "new", posting());

      const runId = registry.enqueue("jane-doe", "new", link());

      expect(asked).toEqual([LINK]);
      expect(registry.list("jane-doe")).toEqual([
        {
          runId: busy,
          kind: "new",
          status: "running",
          startedAt: STARTED,
          steps: [],
          warnings: {},
          retryable: false,
          url: PASTED_LINK,
          source: "jobs.example.com",
          fetchFailed: false,
          archivable: false,
          stop: "cancel",
        },
        {
          runId,
          kind: "new",
          status: "fetching",
          steps: [{ step: "fetch", status: "running", startedAt: STARTED }],
          warnings: {},
          retryable: false,
          url: LINK,
          source: "jobs.example.com",
          fetchFailed: false,
          archivable: false,
          stop: "remove",
        },
      ]);

      answers.get(LINK)!(fetched);
      await settled();

      // It waits its turn for the model like a pasted posting.
      expect(registry.list("jane-doe")[1]).toMatchObject({ runId, status: "queued", steps: [{ step: "fetch", status: "done", startedAt: STARTED, endedAt: STARTED }], url: PAGE });
      expect(started.map((run) => run.runId)).toEqual([busy]);
    });

    it("joins the run queue with the fetched posting once the fetch worked, and starts by itself", async () => {
      const { execute, started } = manualRuns();
      const { fetchPosting, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const runId = registry.enqueue("jane-doe", "new", link());
      expect(started).toEqual([]);

      answers.get(LINK)!(fetched);
      await settled();

      expect(started.map((run) => run.runId)).toEqual([runId]);
      expect(started[0].input).toEqual({ start: { posting: POSTING, url: PAGE, details: {} } });
      expect(statuses(registry)).toEqual(["running"]);
      expect(JSON.stringify(registry.list("jane-doe"))).not.toContain(POSTING);
    });

    it("lists the job's details: the platform from the link, the page's once fetched, then job.md's once saved (F46)", async () => {
      const { execute, sends } = manualRuns();
      const { fetchPosting, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const runId = registry.enqueue("jane-doe", "new", link("https://www.linkedin.com/jobs/search/?currentJobId=4321987650"));
      const details = (run = registry.list("jane-doe")[0]) => ({ title: run.title, company: run.company, companyUrl: run.companyUrl, source: run.source });

      // Until the title is known the row shows the link, and the platform is named from it.
      expect(details()).toEqual({ source: "LinkedIn" });

      answers.get("https://www.linkedin.com/jobs/search/?currentJobId=4321987650")!({
        ok: true,
        text: POSTING,
        url: "https://www.linkedin.com/jobs/view/4321987650",
        details: { title: "Backend Engineer", company: "Globex", company_url: "https://globex.example/", salary: "€60,000 a year" },
      });
      await settled();

      // Known before the analysis ends, while the run is using the model.
      expect(registry.list("jane-doe")[0]).toMatchObject({ status: "running", url: "https://www.linkedin.com/jobs/view/4321987650" });
      expect(details()).toEqual({ title: "Backend Engineer", company: "Globex", companyUrl: "https://globex.example/", source: "LinkedIn" });
      // Only what the row shows is listed.
      expect(JSON.stringify(registry.list("jane-doe"))).not.toContain("€60,000");

      sends.get(runId)!({ type: "saved", id: ID, job: { title: "Backend Engineer", company: "Globex Corporation", companyUrl: "https://globex.example/", source: "LinkedIn" } });
      expect(details()).toEqual({ title: "Backend Engineer", company: "Globex Corporation", companyUrl: "https://globex.example/", source: "LinkedIn" });
    });

    it("keeps the page's details on a Try again of a fetched posting", async () => {
      const { execute, ends } = manualRuns();
      const registry = createRunRegistry(execute, async () => ({ ...fetched, details: { title: "Backend Engineer" } }));
      const runId = registry.enqueue("jane-doe", "new", link());
      await settled();
      ends.get(runId)!.reject(new Error("Can't reach Ollama."));
      await settled();

      const again = registry.retry("jane-doe", runId);

      expect(again).not.toBe("refused");
      const retried = registry.list("jane-doe").find((run) => typeof again === "object" && run.runId === again.runId);
      expect(retried).toMatchObject({ title: "Backend Engineer", source: "jobs.example.com", url: PAGE });
    });

    it("joins the run queue behind the runs that were already waiting when its fetch ended", async () => {
      const { execute } = manualRuns();
      const { fetchPosting, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const busy = registry.enqueue("jane-doe", "new", posting());
      const fromLink = registry.enqueue("jane-doe", "new", link());
      const pasted = registry.enqueue("jane-doe", "new", posting());

      answers.get(LINK)!(fetched);
      await settled();

      expect(registry.list("jane-doe").map((run) => [run.runId, run.status])).toEqual([
        [busy, "running"],
        [pasted, "queued"],
        [fromLink, "queued"],
      ]);
    });

    it("fetches one link at a time, in the order given", async () => {
      const { execute } = manualRuns();
      const { fetchPosting, asked, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const first = registry.enqueue("jane-doe", "new", link("https://jobs.example.com/1"));
      const second = registry.enqueue("john-roe", "new", link("https://jobs.example.com/2"));

      expect(asked).toEqual(["https://jobs.example.com/1"]);
      expect(registry.list("john-roe")).toMatchObject([{ runId: second, status: "fetching", steps: [] }]);

      answers.get("https://jobs.example.com/1")!(refused);
      await settled();

      expect(asked).toEqual(["https://jobs.example.com/1", "https://jobs.example.com/2"]);
      expect(registry.list("jane-doe")).toMatchObject([{ runId: first, status: "failed" }]);
      expect(registry.list("john-roe")).toMatchObject([{ runId: second, steps: [{ step: "fetch", status: "running" }] }]);
    });

    it("lists the first of two links as being fetched and the second as waiting to fetch, until the first is done (F48)", async () => {
      const { execute } = manualRuns();
      const { fetchPosting, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const [first, second] = [LINK, "https://jobs.example.com/2"].map((url) => registry.enqueue("jane-doe", "new", link(url)));
      const waiting = () => registry.list("jane-doe").map((run) => [run.runId, waitingToFetch(run)]);

      expect(waiting()).toEqual([
        [first, false],
        [second, true],
      ]);

      answers.get(LINK)!(fetched);
      await settled();

      expect(waiting()).toEqual([
        [first, false],
        [second, false],
      ]);
      expect(registry.list("jane-doe")[1]).toMatchObject({ runId: second, status: "fetching", steps: [{ step: "fetch", status: "running" }] });
    });

    /** A link run whose fetch failed. */
    async function failedFetch() {
      const runs = manualRuns();
      const fetches = manualFetches();
      const registry = createRunRegistry(runs.execute, fetches.fetchPosting);
      const runId = registry.enqueue("jane-doe", "new", link());
      const ended = followed(registry, "jane-doe", runId);
      fetches.answers.get(LINK)!(refused);
      const events = await ended;
      return { registry, runId, events, ...runs, ...fetches };
    }

    it("never reaches the model when its fetch failed, and is listed as needing the posting's text", async () => {
      const { registry, runId, events, started } = await failedFetch();

      expect(started).toEqual([]);
      expect(events).toEqual([
        { type: "step", step: "fetch", status: "running", at: expect.any(Number) },
        { type: "ended", at: expect.any(Number) },
        { type: "error", message: "The page answered 403." },
      ]);
      expect(registry.list("jane-doe")).toEqual([
        {
          runId,
          kind: "new",
          status: "failed",
          error: "The page answered 403.",
          steps: [{ step: "fetch", status: "running", startedAt: expect.any(Number), endedAt: expect.any(Number) }],
          warnings: {},
          retryable: true,
          url: LINK,
          source: "jobs.example.com",
          fetchFailed: true,
          archivable: true,
          stop: null,
        },
      ]);
    });

    it("fails a fetch that throws", async () => {
      const { execute, started } = manualRuns();
      const throwing = createRunRegistry(execute, async () => {
        throw new Error("boom");
      });
      throwing.enqueue("jane-doe", "new", link());
      await settled();

      expect(throwing.list("jane-doe")[0]).toMatchObject({ status: "failed", fetchFailed: true, error: "Something went wrong while fetching the posting." });
      expect(started).toEqual([]);
    });

    it("takes a fetched posting of more than 50,000 characters whole to the model (F47)", async () => {
      const { execute, started } = manualRuns();
      const long = `${POSTING} `.repeat(2_000);
      expect(long.length).toBeGreaterThan(50_000);
      const registry = createRunRegistry(execute, async () => ({ ok: true, text: long, url: PAGE, details: {} }));
      registry.enqueue("jane-doe", "new", link());
      await settled();

      expect(started[0].input).toEqual({ start: { posting: long, url: PAGE, details: {} } });
    });

    it("moves the same run on with the pasted text, which joins the end of the run queue (F48)", async () => {
      const { registry, runId, started, ends } = await failedFetch();
      const busy = registry.enqueue("jane-doe", "new", posting());
      const waiting = registry.enqueue("jane-doe", "new", posting());

      expect(registry.paste("jane-doe", runId, { posting: POSTING, url: LINK })).toBe("queued");

      // The same row moves on: no second row, and it leaves the "needs the posting's text" state.
      expect(registry.list("jane-doe").map((run) => [run.runId, run.status])).toEqual([
        [busy, "running"],
        [waiting, "queued"],
        [runId, "queued"],
      ]);
      expect(registry.list("jane-doe")[2]).toEqual({
        runId,
        kind: "new",
        status: "queued",
        steps: [],
        warnings: {},
        retryable: false,
        url: LINK,
        source: "jobs.example.com",
        fetchFailed: false,
        archivable: false,
        stop: "cancel",
      });

      for (const id of [busy, waiting]) {
        const ended = followed(registry, "jane-doe", id);
        ends.get(id)!.resolve();
        await ended;
      }
      expect(started.at(-1)).toMatchObject({ runId, input: { start: { posting: POSTING, url: LINK } } });
      expect(JSON.stringify(registry.list("jane-doe"))).not.toContain(POSTING);
    });

    it("pastes only on a run of the same profile that needs its text", async () => {
      const { registry, runId } = await failedFetch();
      const other = registry.enqueue("jane-doe", "new", posting());

      expect(registry.paste("john-roe", runId, { posting: POSTING, url: LINK })).toBe("unknown");
      expect(registry.paste("jane-doe", other, { posting: POSTING, url: LINK })).toBe("refused");
      expect(registry.paste("jane-doe", "no-such-run", { posting: POSTING, url: LINK })).toBe("unknown");
      expect(registry.list("jane-doe").map((run) => [run.runId, run.status])).toEqual([
        [other, "running"],
        [runId, "failed"],
      ]);
    });

    it("fetches the same link again on Try again", async () => {
      const { registry, runId, asked } = await failedFetch();

      const again = registry.retry("jane-doe", runId);

      expect(again).not.toBe("refused");
      expect(asked).toEqual([LINK, LINK]);
      expect(statuses(registry)).toEqual(["fetching", "failed"]);
    });

    it("removes a run while its posting is fetched, stopping the fetch, and it never starts", async () => {
      const { execute, started } = manualRuns();
      const { fetchPosting, answers, signals, asked } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const runId = registry.enqueue("jane-doe", "new", link());
      const next = registry.enqueue("jane-doe", "new", link("https://jobs.example.com/2"));
      const events = followed(registry, "jane-doe", runId);

      expect(registry.remove("john-roe", runId)).toBe("unknown");
      expect(registry.remove("jane-doe", runId)).toBe("removed");

      expect(signals.get(LINK)!.aborted).toBe(true);
      expect((await events).at(-1)).toEqual({ type: "removed" });
      // The fetcher answers a stopped fetch like a failed one; the run is gone all the same.
      answers.get(LINK)!({ ok: false, reason: "The run was cancelled." });
      await settled();
      expect(registry.list("jane-doe").map((run) => run.runId)).toEqual([next]);
      expect(asked).toEqual([LINK, "https://jobs.example.com/2"]);
      expect(started).toEqual([]);
    });

    it("removes a run that waits behind another fetch without stopping that fetch", () => {
      const { execute } = manualRuns();
      const { fetchPosting, signals } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      registry.enqueue("jane-doe", "new", link());
      const waiting = registry.enqueue("jane-doe", "new", link("https://jobs.example.com/2"));

      expect(registry.remove("jane-doe", waiting)).toBe("removed");

      expect(signals.get(LINK)!.aborted).toBe(false);
      expect(statuses(registry)).toEqual(["fetching"]);
    });

    it("doesn't ask for pasted text when the run failed after its fetch, and tries again without fetching", async () => {
      const { execute, ends, started } = manualRuns();
      const { fetchPosting, answers, asked } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const runId = registry.enqueue("jane-doe", "new", link());
      answers.get(LINK)!(fetched);
      await settled();
      const ended = followed(registry, "jane-doe", runId);
      ends.get(runId)!.reject(new Error("Can't reach Ollama."));
      await ended;

      expect(registry.list("jane-doe")[0]).toMatchObject({ url: PAGE, fetchFailed: false, retryable: true });

      registry.retry("jane-doe", runId);
      expect(asked).toEqual([LINK]);
      expect(started.at(-1)!.input).toEqual({ start: { posting: POSTING, url: PAGE, details: {} } });
    });

    it("lists the link as given until the fetch worked, then the address the text was read from (F47)", async () => {
      const { execute, ends } = manualRuns();
      const { fetchPosting, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const given = "https://www.linkedin.com/jobs/search/?currentJobId=4321987650";
      const read = "https://www.linkedin.com/jobs/view/4321987650";
      const failing = "https://jobs.example.com/gone";
      const runId = registry.enqueue("jane-doe", "new", link(given));
      const lost = registry.enqueue("jane-doe", "new", link(failing));
      const url = (id: string) => registry.list("jane-doe").find((run) => run.runId === id)?.url;

      expect(url(runId)).toBe(given);
      answers.get(given)!({ ok: true, text: POSTING, url: read, details: {} });
      await settled();
      expect(url(runId)).toBe(read);

      const ended = followed(registry, "jane-doe", runId);
      ends.get(runId)!.resolve();
      await ended;
      expect(url(runId)).toBe(read);

      // A fetch that failed keeps the link as given.
      answers.get(failing)!(refused);
      await settled();
      expect(url(lost)).toBe(failing);
    });

    it("lists the link kept with a pasted posting, never the posting", () => {
      const { execute } = manualRuns();
      const registry = createRunRegistry(execute);
      registry.enqueue("jane-doe", "new", { start: { posting: POSTING, url: LINK } });

      expect(registry.list("jane-doe")[0]).toMatchObject({ url: LINK, fetchFailed: false });
      expect(JSON.stringify(registry.list("jane-doe"))).not.toContain(POSTING);
    });

    it("logs nothing, and neither lists nor streams the fetched posting (Art. III.4)", async () => {
      const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
      const { execute, ends } = manualRuns();
      const { fetchPosting, answers } = manualFetches();
      const registry = createRunRegistry(execute, fetchPosting);
      const runId = registry.enqueue("jane-doe", "new", link());
      const ended = followed(registry, "jane-doe", runId);
      answers.get(LINK)!(fetched);
      await settled();
      ends.get(runId)!.reject(new Error("The model took too long."));
      const events = await ended;

      for (const log of logs) expect(log).not.toHaveBeenCalled();
      expect(JSON.stringify([registry.list("jane-doe"), events])).not.toContain(POSTING);
    });

    describe("an Indeed link (F47)", () => {
      const INDEED = "https://ie.indeed.com/viewjob?jk=1";
      const BLOCKED = "Indeed blocks automated requests. Paste the posting's text instead.";

      it("becomes a row that needs its text, without any request and without Try again", async () => {
        const { execute, started } = manualRuns();
        const { fetchPosting, asked } = manualFetches();
        const registry = createRunRegistry(execute, fetchPosting);

        const runId = registry.enqueue("jane-doe", "new", link(INDEED));

        expect(asked).toEqual([]);
        expect(registry.list("jane-doe")).toEqual([
          {
            runId,
            kind: "new",
            status: "failed",
            error: BLOCKED,
            steps: [],
            warnings: {},
            retryable: false,
            url: INDEED,
            source: "Indeed",
            fetchFailed: true,
            archivable: true,
            stop: "cancel",
          },
        ]);
        expect(registry.retry("jane-doe", runId)).toBe("refused");
        expect(await followed(registry, "jane-doe", runId)).toEqual([{ type: "error", message: BLOCKED }]);
        await settled();
        expect(asked).toEqual([]);
        expect(started).toEqual([]);
      });

      it("leaves the other links of a list to be fetched and run as usual", async () => {
        const { execute, started } = manualRuns();
        const { fetchPosting, asked, answers } = manualFetches();
        const registry = createRunRegistry(execute, fetchPosting);
        const [first, indeed, last] = [LINK, INDEED, "https://jobs.example.com/2"].map((url) => registry.enqueue("jane-doe", "new", link(url)));

        answers.get(LINK)!(fetched);
        await settled();

        expect(asked).toEqual([LINK, "https://jobs.example.com/2"]);
        expect(started.map((run) => run.runId)).toEqual([first]);
        expect(registry.list("jane-doe").map((run) => [run.runId, run.status, run.fetchFailed])).toEqual([
          [first, "running", false],
          [last, "fetching", false],
          [indeed, "failed", true],
        ]);
      });

      it("is cancelled with its X and stays listed, taking its pasted text, without Try again (F26)", async () => {
        const { execute, started } = manualRuns();
        const { fetchPosting, asked } = manualFetches();
        const registry = createRunRegistry(execute, fetchPosting);
        const runId = registry.enqueue("jane-doe", "new", link(INDEED));

        expect(registry.remove("john-roe", runId)).toBe("unknown");
        expect(registry.remove("jane-doe", runId)).toBe("cancelled");

        expect(registry.list("jane-doe")).toEqual([
          expect.objectContaining({ runId, status: "cancelled", error: BLOCKED, fetchFailed: true, retryable: false, archivable: true }),
        ]);
        expect(registry.remove("jane-doe", runId)).toBe("ended");
        expect(registry.retry("jane-doe", runId)).toBe("refused");
        expect(registry.paste("jane-doe", runId, { posting: POSTING, url: INDEED })).toBe("queued");
        await settled();
        expect(started.map((run) => run.runId)).toEqual([runId]);
        expect(asked).toEqual([]);
      });

      it("moves on with its pasted text, which keeps the Indeed link, and never fetches it (F48)", async () => {
        const { execute, started, ends } = manualRuns();
        const { fetchPosting, asked } = manualFetches();
        const registry = createRunRegistry(execute, fetchPosting);
        const runId = registry.enqueue("jane-doe", "new", link(INDEED));

        expect(registry.paste("jane-doe", runId, { posting: POSTING, url: INDEED })).toBe("queued");

        expect(registry.list("jane-doe").map((run) => [run.runId, run.status, run.url, run.fetchFailed])).toEqual([
          [runId, "running", INDEED, false],
        ]);
        expect(started.at(-1)).toMatchObject({ runId, input: { start: { posting: POSTING, url: INDEED } } });

        // Its generation fails: "Try again" queues the pasted text, and Indeed is still never requested.
        const ended = followed(registry, "jane-doe", runId);
        ends.get(runId)!.reject(new Error("Can't reach Ollama."));
        await ended;
        expect(registry.list("jane-doe")[0]).toMatchObject({ runId, status: "failed", fetchFailed: false, retryable: true });
        registry.retry("jane-doe", runId);
        await settled();
        expect(started.at(-1)!.input).toEqual({ start: { posting: POSTING, url: INDEED } });
        expect(asked).toEqual([]);
      });
    });

    describe("its application's folder (F50)", () => {
      /** Application folders kept in memory. `hold` keeps each `create` waiting until it is let go. */
      function memoryFolders() {
        const made: string[] = [];
        const written: [string, PostingStart][] = [];
        const removed: string[] = [];
        const held: (() => void)[] = [];
        const state = { hold: false, fails: false, problem: null as string | null };
        const folders: RunFolders = {
          async create(profile, url) {
            if (state.hold) await new Promise<void>((resolve) => held.push(resolve));
            if (state.fails) throw new Error("EACCES: permission denied, mkdir 'applications/x'");
            made.push(`${profile}:${url}`);
            return `application-${made.length}`;
          },
          async fetched(_profile, id, posting) {
            written.push([id, posting]);
            return state.problem;
          },
          async remove(_profile, id) {
            removed.push(id);
          },
        };
        return { folders, made, written, removed, held, state };
      }

      it("makes the folder as the link's fetch starts, never while it waits, and writes the fetched posting into it", async () => {
        const { execute, started } = manualRuns();
        const { fetchPosting, answers, asked } = manualFetches();
        const { folders, made, written } = memoryFolders();
        const registry = createRunRegistry(execute, fetchPosting, undefined, folders);
        const runId = registry.enqueue("jane-doe", "new", link());
        const waiting = registry.enqueue("jane-doe", "new", link("https://jobs.example.com/2"));
        await settled();

        expect(made).toEqual([`jane-doe:${LINK}`]);
        expect(asked).toEqual([LINK]);
        expect(registry.list("jane-doe").map((run) => [run.runId, run.applicationId])).toEqual([
          [runId, "application-1"],
          [waiting, undefined],
        ]);

        answers.get(LINK)!(fetched);
        await settled();

        expect(written).toEqual([["application-1", { posting: POSTING, url: PAGE, details: {} }]]);
        expect(started.map((run) => [run.runId, run.applicationId])).toEqual([[runId, "application-1"]]);
        expect(made).toEqual([`jane-doe:${LINK}`, "jane-doe:https://jobs.example.com/2"]);
      });

      it("deletes the folder made for a link the X removed while its folder was being made, never fetching it", async () => {
        const { execute } = manualRuns();
        const { fetchPosting, asked } = manualFetches();
        const { folders, held, removed, state } = memoryFolders();
        state.hold = true;
        const registry = createRunRegistry(execute, fetchPosting, undefined, folders);
        const runId = registry.enqueue("jane-doe", "new", link());
        await settled();

        expect(registry.remove("jane-doe", runId)).toBe("removed");
        held[0]();
        await settled();

        expect(removed).toEqual(["application-1"]);
        expect(asked).toEqual([]);
        expect(registry.list("jane-doe")).toEqual([]);
      });

      it("deletes the folder made for a link the X removed while it was fetched, writing nothing into it", async () => {
        const { execute } = manualRuns();
        const { fetchPosting, answers, signals } = manualFetches();
        const { folders, written, removed } = memoryFolders();
        const registry = createRunRegistry(execute, fetchPosting, undefined, folders);
        const runId = registry.enqueue("jane-doe", "new", link());
        await settled();

        expect(registry.remove("jane-doe", runId)).toBe("removed");
        expect(signals.get(LINK)!.aborted).toBe(true);
        answers.get(LINK)!(fetched);
        await settled();

        expect(written).toEqual([]);
        expect(removed).toEqual(["application-1"]);
      });

      it("leaves alone the folder of an application whose link is fetched again, when the X removes it", async () => {
        const { execute } = manualRuns();
        const { fetchPosting, answers } = manualFetches();
        const { folders, made, removed } = memoryFolders();
        const registry = createRunRegistry(execute, fetchPosting, undefined, folders);
        const runId = registry.enqueue("jane-doe", "retry", { start: { url: LINK }, applicationId: "saved-application" });
        await settled();

        expect(registry.list("jane-doe")[0]).toMatchObject({ runId, status: "fetching", applicationId: "saved-application" });
        expect(registry.remove("jane-doe", runId)).toBe("removed");
        answers.get(LINK)!(refused);
        await settled();

        expect(made).toEqual([]);
        expect(removed).toEqual([]);
      });

      it("fails the fetch when its folder can't be made, or its job.md can't take the posting", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const { execute, started } = manualRuns();
        const { fetchPosting, answers, asked } = manualFetches();
        const { folders, state } = memoryFolders();
        const registry = createRunRegistry(execute, fetchPosting, undefined, folders);
        state.fails = true;
        const unsaved = registry.enqueue("jane-doe", "new", link());
        await settled();

        expect(registry.list("jane-doe")[0]).toMatchObject({ runId: unsaved, status: "failed", error: FOLDER_FAILED, fetchFailed: true });
        expect(asked).toEqual([]);
        expect(error).toHaveBeenCalled();

        state.fails = false;
        state.problem = "applications/application-1/job.md has problems: url: is required";
        const invalid = registry.enqueue("jane-doe", "new", link("https://jobs.example.com/2"));
        await settled();
        answers.get("https://jobs.example.com/2")!(fetched);
        await settled();

        expect(registry.list("jane-doe")[0]).toMatchObject({ runId: invalid, status: "failed", error: state.problem, applicationId: "application-1" });
        expect(started).toEqual([]);
      });

      it("fetches a failed fetch's link again into the same folder when it is tried again", async () => {
        const { execute } = manualRuns();
        const { fetchPosting, answers, asked } = manualFetches();
        const { folders, made, written } = memoryFolders();
        const registry = createRunRegistry(execute, fetchPosting, undefined, folders);
        const runId = registry.enqueue("jane-doe", "new", link());
        await settled();
        answers.get(LINK)!(refused);
        await settled();
        expect(registry.list("jane-doe")[0]).toMatchObject({ status: "failed", retryable: true, applicationId: "application-1" });

        const again = registry.retry("jane-doe", runId);
        await settled();
        answers.get(LINK)!(fetched);
        await settled();

        expect(asked).toEqual([LINK, LINK]);
        expect(made).toHaveLength(1);
        expect(written).toEqual([["application-1", { posting: POSTING, url: PAGE, details: {} }]]);
        expect(registry.list("jane-doe").find((run) => typeof again === "object" && run.runId === again.runId)).toMatchObject({
          status: "running",
          applicationId: "application-1",
        });
      });

      it("says which application takes a run's pasted text, for a run that needs it only", async () => {
        const { execute } = manualRuns();
        const { fetchPosting, answers } = manualFetches();
        const registry = createRunRegistry(execute, fetchPosting, undefined, memoryFolders().folders);
        const runId = registry.enqueue("jane-doe", "new", link());
        await settled();

        expect(registry.pasteTarget("jane-doe", runId)).toBe("refused");
        answers.get(LINK)!(refused);
        await settled();
        expect(registry.pasteTarget("jane-doe", runId)).toEqual({ applicationId: "application-1" });
        expect(registry.pasteTarget("john-roe", runId)).toBe("unknown");
      });
    });

    describe("a list of links (F33)", () => {
      const LINKS = ["https://jobs.example.com/1", "https://jobs.example.com/2", "https://jobs.example.com/3"];
      const page = (url: string): FetchedPosting => ({ ok: true, text: `${POSTING} ${url}`, url, details: {} });

      it("runs the links one after another in the order given, without further action", async () => {
        const { execute, started, ends } = manualRuns();
        const { fetchPosting, asked, answers } = manualFetches();
        const registry = createRunRegistry(execute, fetchPosting);
        const ids = LINKS.map((url) => registry.enqueue("jane-doe", "new", link(url)));

        expect(registry.list("jane-doe").map((run) => [run.runId, run.status, run.url])).toEqual(ids.map((id, i) => [id, "fetching", LINKS[i]]));
        for (const url of LINKS) {
          answers.get(url)!(page(url));
          await settled();
        }
        expect(asked).toEqual(LINKS);
        expect(statuses(registry)).toEqual(["running", "queued", "queued"]);

        for (const id of ids) {
          expect(started.at(-1)!.runId).toBe(id);
          const ended = followed(registry, "jane-doe", id);
          ends.get(id)!.resolve();
          await ended;
        }

        expect(started.map((run) => run.input)).toEqual(
          LINKS.map((url) => ({ start: { posting: `${POSTING} ${url}`, url, details: {} } })),
        );
        expect(statuses(registry)).toEqual(["done", "done", "done"]);
      });

      it("goes on with the next link when one fails to fetch, and lists the failed one with its reason and Try again", async () => {
        const { execute, started, ends } = manualRuns();
        const { fetchPosting, asked, answers } = manualFetches();
        const registry = createRunRegistry(execute, fetchPosting);
        const [first, second, third] = LINKS.map((url) => registry.enqueue("jane-doe", "new", link(url)));

        answers.get(LINKS[0])!(page(LINKS[0]));
        await settled();
        answers.get(LINKS[1])!(refused);
        await settled();
        answers.get(LINKS[2])!(page(LINKS[2]));
        await settled();
        for (const id of [first, third]) {
          const ended = followed(registry, "jane-doe", id);
          ends.get(id)!.resolve();
          await ended;
        }

        // The second link never reached the model.
        expect(started.map((run) => run.runId)).toEqual([first, third]);
        expect(registry.list("jane-doe").map((run) => [run.runId, run.status])).toEqual([
          [third, "done"],
          [first, "done"],
          [second, "failed"],
        ]);
        expect(registry.list("jane-doe")[2]).toMatchObject({
          error: "The page answered 403.",
          url: LINKS[1],
          retryable: true,
          fetchFailed: true,
        });

        // "Try again" puts the same link in the fetch queue again.
        expect(registry.retry("jane-doe", second)).not.toBe("refused");
        expect(asked).toEqual([...LINKS, LINKS[1]]);
      });
    });
  });

  describe("archiving and restoring (F48)", () => {
    const AT = "2026-11-21T20:45:00.000Z";

    /** One run of each kind: finished, failed, cancelled, running and waiting. */
    async function everyKind() {
      const runs = manualRuns();
      const registry = createRunRegistry(runs.execute, undefined, () => STARTED);
      const ids = ["finished", "failed", "cancelled", "running", "waiting"].map(() => registry.enqueue("jane-doe", "new", posting()));
      const [finished, failed, cancelled] = ids;
      for (const [runId, end] of [[finished, "resolve"], [failed, "reject"]] as const) {
        const ended = followed(registry, "jane-doe", runId);
        runs.ends.get(runId)![end](new Error("Can't reach Ollama."));
        await ended;
      }
      const ended = followed(registry, "jane-doe", cancelled);
      registry.remove("jane-doe", cancelled);
      runs.ends.get(cancelled)!.reject(new LlmError("cancelled", "The run was cancelled."));
      await ended;
      return { registry, ids, ...runs };
    }

    it("lists the archive button on cancelled, failed and finished runs only", async () => {
      const { registry, ids } = await everyKind();
      const [finished, failed, cancelled, running, waiting] = ids;

      expect(registry.list("jane-doe").map((run) => [run.runId, run.status, run.archivable])).toEqual([
        [running, "running", false],
        [waiting, "queued", false],
        [cancelled, "cancelled", true],
        [failed, "failed", true],
        [finished, "done", true],
      ]);
      expect(registry.archiveTarget("jane-doe", running)).toBe("refused");
      expect(registry.archiveTarget("jane-doe", waiting)).toBe("refused");
      expect(registry.archiveTarget("jane-doe", "no-such-run")).toBe("unknown");
      expect(registry.archiveTarget("jane-doe", failed)).toEqual({ runId: failed });
    });

    it("deletes an archived run without an application that never finished, once asked (F26)", async () => {
      const { registry, ids } = await everyKind();
      const [finished, failed] = ids;
      registry.archive("jane-doe", { runId: failed }, AT);
      registry.archive("jane-doe", { runId: finished }, AT);

      expect(registry.remove("john-roe", failed)).toBe("unknown");
      expect(registry.remove("jane-doe", finished)).toBe("ended");
      expect(registry.listArchived("jane-doe").map((run) => [run.runId, run.archivedAt, run.stop])).toEqual([
        [finished, AT, null],
        [failed, AT, null],
      ]);
      expect(registry.listArchived("john-roe")).toEqual([]);
      expect(registry.remove("jane-doe", failed)).toBe("removed");
      expect(registry.remove("jane-doe", failed)).toBe("unknown");
      expect(registry.listArchived("jane-doe").map((run) => run.runId)).toEqual([finished]);
      expect(registry.restoreTarget("jane-doe", failed)).toBe("unknown");
      expect(registry.restoreTarget("jane-doe", finished)).toEqual({ runId: finished });
    });

    it("takes an archived row out of the list, keeps it in memory, and restores it as cancelled with Try again", async () => {
      const { registry, ids } = await everyKind();
      const [finished, failed] = ids;

      registry.archive("jane-doe", { runId: failed }, AT);
      registry.archive("jane-doe", { runId: finished }, AT);
      expect(registry.list("jane-doe").map((run) => run.runId)).not.toContain(failed);
      expect(registry.list("jane-doe").map((run) => run.runId)).not.toContain(finished);
      expect(registry.archiveTarget("jane-doe", failed)).toBe("refused");
      expect(registry.retry("jane-doe", failed)).toBe("refused");

      expect(registry.restoreTarget("jane-doe", failed)).toEqual({ runId: failed });
      registry.restore("jane-doe", { runId: failed });
      registry.restore("jane-doe", { runId: finished });
      expect(registry.list("jane-doe").filter((run) => run.runId === failed || run.runId === finished)).toMatchObject([
        { runId: failed, status: "cancelled", retryable: true, archivable: true },
        { runId: finished, status: "done", retryable: false, archivable: true },
      ]);
      expect(registry.restoreTarget("jane-doe", failed)).toBe("refused");
      expect(registry.retry("jane-doe", failed)).toEqual({ runId: expect.any(String) });
    });

    it("archives an application's runs together, and says when one of them still waits", async () => {
      const { execute, ends } = manualRuns();
      const registry = createRunRegistry(execute, undefined, () => STARTED);
      const first = registry.enqueue("jane-doe", "retry", { start: { id: ID } });
      const verify = registry.enqueue("jane-doe", "verify", { start: { id: ID } });

      expect(registry.busy("jane-doe", { applicationId: ID })).toBe(true);
      let ended = followed(registry, "jane-doe", first);
      ends.get(first)!.reject(new Error("The model took too long."));
      await ended;
      // "Verify again" on the same application is still running.
      expect(registry.archiveTarget("jane-doe", first)).toBe("refused");

      ended = followed(registry, "jane-doe", verify);
      ends.get(verify)!.resolve();
      await ended;
      expect(registry.busy("jane-doe", { applicationId: ID })).toBe(false);
      expect(registry.archiveTarget("jane-doe", first)).toEqual({ applicationId: ID });

      registry.archive("jane-doe", { applicationId: ID }, AT);
      expect(registry.list("jane-doe")).toEqual([]);
      registry.restore("jane-doe", { applicationId: ID });
      expect(registry.list("jane-doe").map((run) => [run.runId, run.status])).toEqual([
        [verify, "done"],
        [first, "cancelled"],
      ]);
    });

    it("never archives or restores another profile's run (Art. III.7)", async () => {
      const { registry, ids } = await everyKind();
      const failed = ids[1];

      expect(registry.archiveTarget("john-roe", failed)).toBe("unknown");
      registry.archive("john-roe", { runId: failed }, AT);
      expect(registry.list("jane-doe").map((run) => run.runId)).toContain(failed);

      registry.archive("jane-doe", { runId: failed }, AT);
      expect(registry.restoreTarget("john-roe", failed)).toBe("unknown");
      registry.restore("john-roe", { runId: failed });
      expect(registry.list("jane-doe").map((run) => run.runId)).not.toContain(failed);
    });
  });

  it("never logs the posting a run holds (Art. III.4)", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const { execute, ends } = manualRuns();
    const registry = createRunRegistry(execute, undefined, () => STARTED);
    const failing = registry.enqueue("jane-doe", "new", posting());
    const waiting = registry.enqueue("jane-doe", "new", posting());
    const removed = registry.enqueue("jane-doe", "new", posting());

    registry.remove("jane-doe", removed);
    const failed = followed(registry, "jane-doe", failing);
    ends.get(failing)!.reject(new Error("The model took too long."));
    const events = await failed;
    const done = followed(registry, "jane-doe", waiting);
    ends.get(waiting)!.resolve();
    await done;

    for (const log of logs) expect(log).not.toHaveBeenCalled();
    // The posting isn't in what the list or the stream hand out either.
    expect(JSON.stringify([registry.list("jane-doe"), events])).not.toContain(POSTING);
  });
});
