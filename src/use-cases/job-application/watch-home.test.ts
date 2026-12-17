import { describe, expect, it, vi } from "vitest";
import type { Home } from "@/use-cases/job-application/resume-list";
import { createRunRegistry, type ExecuteRun, type RunRegistry } from "@/use-cases/runs/registry";
import { createWatchHome } from "./watch-home";

const POSTING = { start: { posting: "Globex is hiring a Backend Engineer.", url: "https://jobs.example.com/1" } };

/** Runs that only end when the test says so, and whose events the test sends. */
function manualRuns() {
  const sends = new Map<string, Parameters<ExecuteRun>[1]>();
  const ends = new Map<string, () => void>();
  const execute: ExecuteRun = (run, send) => {
    sends.set(run.runId, send);
    return new Promise((resolve) => ends.set(run.runId, resolve));
  };
  return { execute, sends, ends };
}

/** A list read from the registry, as the real one is, plus a file version the test can change. */
function homes(registry: RunRegistry) {
  const files = { version: 0 };
  const readHome = vi.fn(async (slug: string): Promise<Home> => ({
    runs: registry.list(slug),
    list: [{ key: `files-${files.version}` } as unknown as Home["list"][number]],
    skills: registry.skillRuns(slug),
  }));
  return { readHome, files };
}

function setup() {
  const { execute, sends, ends } = manualRuns();
  const registry = createRunRegistry(execute, undefined, () => 1_000);
  const { readHome, files } = homes(registry);
  const fileListeners = new Set<(slug: string) => void>();
  const watchHome = createWatchHome({
    readHome,
    registry: () => registry,
    onFilesChanged: (listener) => {
      fileListeners.add(listener);
      return () => fileListeners.delete(listener);
    },
  });
  const filesChanged = (slug: string) => fileListeners.forEach((listener) => listener(slug));
  return { registry, sends, ends, readHome, files, watchHome, filesChanged, fileListeners };
}

/** Lets the microtasks and the list's read run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("pushing the list of resumes (F53)", () => {
  it("sends the profile's list at once, then each time a run changes what it shows", async () => {
    const { registry, sends, watchHome } = setup();
    const sent: Home[] = [];
    watchHome("jane-doe", (home) => sent.push(home));
    await settle();
    expect(sent).toHaveLength(1);
    expect(sent[0].runs).toEqual([]);

    const runId = registry.enqueue("jane-doe", "new", POSTING);
    await settle();
    expect(sent.at(-1)!.runs.map((run) => run.runId)).toEqual([runId]);

    const count = sent.length;
    sends.get(runId)!({ type: "step", step: "analyse", status: "running" });
    await settle();
    expect(sent).toHaveLength(count + 1);
    expect(sent.at(-1)!.runs[0].steps.map((step) => step.step)).toEqual(["analyse"]);
  });

  it("sends nothing, and reads nothing, while the model only sends tokens", async () => {
    const { registry, sends, watchHome, readHome } = setup();
    const runId = registry.enqueue("jane-doe", "new", POSTING);
    sends.get(runId)!({ type: "step", step: "analyse", status: "running" });
    const sent: Home[] = [];
    watchHome("jane-doe", (home) => sent.push(home));
    await settle();
    const reads = readHome.mock.calls.length;

    for (let tokens = 1; tokens <= 50; tokens++) sends.get(runId)!({ type: "progress", step: "analyse", phase: "writing", tokens });
    await settle();

    expect(sent).toHaveLength(1);
    expect(readHome.mock.calls.length).toBe(reads);
  });

  it("sends a run's end, and the next run starting", async () => {
    const { registry, ends, watchHome } = setup();
    const first = registry.enqueue("jane-doe", "new", POSTING);
    const second = registry.enqueue("jane-doe", "new", POSTING);
    const sent: Home[] = [];
    watchHome("jane-doe", (home) => sent.push(home));
    await settle();

    ends.get(first)!();
    await settle();
    await settle();

    const statuses = Object.fromEntries(sent.at(-1)!.runs.map((run) => [run.runId, run.status]));
    expect(statuses).toEqual({ [first]: "done", [second]: "running" });
  });

  it("never sends another profile's runs, nor reads its list again for them (Art. III.7)", async () => {
    const { registry, watchHome, readHome } = setup();
    const sent: Home[] = [];
    watchHome("jane-doe", (home) => sent.push(home));
    await settle();
    const reads = readHome.mock.calls.length;

    registry.enqueue("john-roe", "new", POSTING);
    await settle();

    expect(sent).toHaveLength(1);
    expect(readHome.mock.calls.length).toBe(reads);
    expect(readHome.mock.calls.every(([slug]) => slug === "jane-doe")).toBe(true);
  });

  it("reads the list again when the app wrote the profile's files, and sends it only when it changed", async () => {
    const { watchHome, filesChanged, files } = setup();
    const sent: Home[] = [];
    watchHome("jane-doe", (home) => sent.push(home));
    await settle();

    filesChanged("jane-doe");
    await settle();
    expect(sent).toHaveLength(1);

    files.version = 1;
    filesChanged("john-roe");
    await settle();
    expect(sent).toHaveLength(1);

    filesChanged("jane-doe");
    await settle();
    expect(sent).toHaveLength(2);
    expect(sent[1].list).toEqual([{ key: "files-1" }]);
  });

  it("sends nothing more once stopped, and stops listening", async () => {
    const { registry, watchHome, filesChanged, files, fileListeners } = setup();
    const sent: Home[] = [];
    const stop = watchHome("jane-doe", (home) => sent.push(home));
    await settle();

    stop();
    registry.enqueue("jane-doe", "new", POSTING);
    files.version = 1;
    filesChanged("jane-doe");
    await settle();

    expect(sent).toHaveLength(1);
    expect(fileListeners.size).toBe(0);
  });
});
