// The order of the resume's experience (F75): from the most recent job to the oldest, whatever
// order the model wrote it in, so it doesn't depend on the model (Art. V.6). Only the order
// changes: no job is added, removed or edited, and each keeps its sources (Art. II.1, II.2).

/** A date as text that compares in time order: a `YYYY-MM` date counts as the start of its month. */
const day = (date: string) => (date.length === "YYYY-MM".length ? `${date}-01` : date);

/** Latest first: a negative number when `a` is later than `b`. */
const latestFirst = (a: string, b: string) => (a === b ? 0 : a > b ? -1 : 1);

/**
 * The experience from the most recent job to the oldest: current jobs (`end: present`) first,
 * then by `end`, latest first; jobs with the same `end` (two current jobs included) by `start`,
 * latest first; jobs equal on both keep their order. Answers a new list.
 */
export function experienceNewestFirst<T extends { start: string; end: string }>(experience: readonly T[]): T[] {
  // "present" is later than any date; Array.prototype.sort is stable, so ties keep their order.
  const end = (job: T) => (job.end === "present" ? "9999-99-99" : day(job.end));
  return [...experience].sort((a, b) => latestFirst(end(a), end(b)) || latestFirst(day(a.start), day(b.start)));
}
