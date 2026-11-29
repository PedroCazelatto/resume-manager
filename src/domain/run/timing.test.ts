import { describe, expect, it } from "vitest";
import { pasteText, recordEvent, runSteps, type QueuedRun } from "./queue";
import { endSteps, stepEvent, stepSeconds, totalSeconds, type RunStepState } from "./timing";

// The registry's stamps, faked (Art. V.3: the domain reads no clock).
const T = Date.UTC(2026, 10, 29, 9, 0, 0);
const s = (seconds: number) => T + seconds * 1000;

function steps(...events: Parameters<typeof stepEvent>[1][]): RunStepState[] {
  return events.reduce<RunStepState[]>((current, event) => stepEvent(current, event), []);
}

describe("step times (F59)", () => {
  it("times a step from its start to its end, and the running one until now", () => {
    const run = steps(
      { step: "analyse", status: "running", at: s(0) },
      { step: "analyse", status: "done", at: s(48) },
      { step: "tailor", status: "running", at: s(48) },
    );
    expect(run).toEqual([
      { step: "analyse", status: "done", startedAt: s(0), endedAt: s(48) },
      { step: "tailor", status: "running", startedAt: s(48) },
    ]);
    expect(stepSeconds(run[0], s(500))).toBe(48);
    expect(stepSeconds(run[1], s(60.9))).toBe(12);
    expect(totalSeconds(run, s(60))).toBe(60);
  });

  it("gives no time to a step a \"Try again\" skipped, which is only told as done", () => {
    const run = steps({ step: "analyse", status: "done", at: s(0) }, { step: "save", status: "done", at: s(0) }, { step: "tailor", status: "running", at: s(1) });
    expect(run.map((state) => stepSeconds(state, s(11)))).toEqual([null, null, 10]);
    // A new run's total starts from zero: only what it ran counts.
    expect(totalSeconds(run, s(11))).toBe(10);
  });

  it("stops a step the run failed or was cancelled in when the run ended, keeping it unfinished", () => {
    const run = endSteps(steps({ step: "review", status: "running", at: s(10) }), s(40));
    expect(run).toEqual([{ step: "review", status: "running", startedAt: s(10), endedAt: s(40) }]);
    expect(stepSeconds(run[0], s(1000))).toBe(30);
    expect(totalSeconds(run, s(1000))).toBe(30);
    // A later end doesn't move it.
    expect(endSteps(run, s(90))).toEqual(run);
  });

  it("leaves waiting out of the total: only the steps' own times add up", () => {
    // Fetched in 5 s, then waited 100 s in the run queue, then analysed in 20 s.
    const run = steps(
      { step: "fetch", status: "running", at: s(0) },
      { step: "fetch", status: "done", at: s(5) },
      { step: "analyse", status: "running", at: s(105) },
      { step: "analyse", status: "done", at: s(125) },
    );
    expect(totalSeconds(run, s(200))).toBe(25);
  });

  it("has no total while no step has a time, as after a restart or for steps recorded without stamps", () => {
    expect(totalSeconds([], s(0))).toBeNull();
    expect(totalSeconds(steps({ step: "analyse", status: "running" }, { step: "analyse", status: "done" }), s(10))).toBeNull();
  });

  it("starts a step's time again when it runs again", () => {
    const run = steps({ step: "check", status: "running", at: s(0) }, { step: "check", status: "done", at: s(2) }, { step: "check", status: "running", at: s(30) });
    expect(run).toEqual([{ step: "check", status: "running", startedAt: s(30) }]);
  });

  it("leaves the wait for pasted text out: the run starts its steps again once the text comes", () => {
    const failed: QueuedRun = {
      runId: "r1",
      profile: "jane-doe",
      kind: "new",
      input: {},
      status: "failed",
      events: [{ type: "step", step: "fetch", status: "running", at: s(0) }, { type: "ended", at: s(3) }],
    };
    // Ten minutes later the text is pasted, and the analysis takes 20 s.
    const { runs } = pasteText([failed], "jane-doe", "r1", {});
    const later = [
      { type: "step", step: "analyse", status: "running", at: s(600) },
      { type: "step", step: "analyse", status: "done", at: s(620) },
    ] as const;
    const analysed = later.reduce((current, event) => recordEvent(current, "r1", event), runs);
    expect(totalSeconds(runSteps(analysed[0].events).steps, s(9999))).toBe(20);
  });
});
