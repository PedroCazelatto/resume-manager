// What a use case answers (Art. V.3): its value, or why it didn't do it. The driving side
// (src/app) turns a problem into its HTTP status: "invalid" input, an "unknown" run or
// application, or a "conflict" with the state it is in.

export type Problem = "invalid" | "unknown" | "conflict";

export type Outcome<T = undefined> = { ok: true; value: T } | { ok: false; problem: Problem; error: string };

export function ok(): Outcome<undefined>;
export function ok<T>(value: T): Outcome<T>;
export function ok<T>(value?: T): Outcome<T | undefined> {
  return { ok: true, value };
}

export function fail(problem: Problem, error: string): { ok: false; problem: Problem; error: string } {
  return { ok: false, problem, error };
}
