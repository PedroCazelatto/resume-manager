import type { RunStep } from "./events";
import { elapsedSeconds } from "./reconnect";

// How long each step of a run took, and the run's total (F59). The times are the run registry's
// stamps, in milliseconds since the epoch; the domain reads no clock, so `now` is always given
// (Art. V.3). A run keeps its times in memory only.

/** A step of a run, how far it got, and when it ran. */
export interface RunStepState {
  step: RunStep;
  status: "running" | "done";
  /** When the step started; absent for a step a "Try again" skipped, whose output was saved. */
  startedAt?: number;
  /** When it finished, or stopped because the run failed or was cancelled during it. */
  endedAt?: number;
}

/** Applies a step's event, stamped with `at` when the registry recorded it. */
export function stepEvent(
  steps: readonly RunStepState[],
  event: { step: RunStep; status: "running" | "done"; at?: number },
): RunStepState[] {
  const known = steps.find((state) => state.step === event.step);
  if (!known) {
    // A step that is only told as done was skipped: it has no time.
    return [...steps, { step: event.step, status: event.status, ...(event.status === "running" && event.at !== undefined ? { startedAt: event.at } : {}) }];
  }
  return steps.map((state) => {
    if (state !== known) return state;
    if (event.status === "running") {
      const restarted: RunStepState = { step: state.step, status: "running" };
      return event.at === undefined ? restarted : { ...restarted, startedAt: event.at };
    }
    return { ...state, status: "done", ...(state.startedAt !== undefined && event.at !== undefined ? { endedAt: event.at } : {}) };
  });
}

/** The run ended at `at`, done, failed or cancelled: a step still running stopped then. */
export function endSteps(steps: readonly RunStepState[], at: number): RunStepState[] {
  return steps.map((state) =>
    state.status === "running" && state.startedAt !== undefined && state.endedAt === undefined ? { ...state, endedAt: at } : state,
  );
}

/** A step's whole seconds: until it ended, or until `now` while it runs; null without a time. */
export function stepSeconds(state: RunStepState, now: number): number | null {
  if (state.startedAt === undefined) return null;
  if (state.status === "done" && state.endedAt === undefined) return null;
  return elapsedSeconds(state.startedAt, state.endedAt ?? now);
}

/**
 * The run's total in whole seconds: the sum of its steps' times, so waiting, in a queue or for
 * pasted text, never counts. Null when no step has a time.
 */
export function totalSeconds(steps: readonly RunStepState[], now: number): number | null {
  const timed = steps.filter((state) => stepSeconds(state, now) !== null);
  if (timed.length === 0) return null;
  const ms = timed.reduce((sum, state) => sum + Math.max(0, (state.endedAt ?? now) - (state.startedAt ?? now)), 0);
  return Math.floor(ms / 1000);
}
