import type { ApplicationSummary } from "./summary";
import type { RunStep } from "../run/events";
import { waitingToFetch, type RunKind, type RunStatus, type RunStepState } from "../run/queue";

// The sidebar's list of resumes (F55): one card per application of the selected profile, read
// from its files, together with its runs in memory, plus a card for each run that has no
// application yet (a link waiting to fetch). The card of the resume shown on the main screen
// also gives that screen's top area its state, progress and actions. These functions only
// compute the cards; the app reads the files and the runs (Art. V.3). Archiving is disabled in
// this version (F56), so archived runs aren't listed and `archived_at` isn't looked at.

/** What the list reads of a run in memory, as `GET /api/runs` lists it. */
export interface HomeRun {
  runId: string;
  kind: RunKind;
  status: RunStatus;
  applicationId?: string;
  title?: string;
  company?: string;
  url?: string;
  error?: string;
  steps: RunStepState[];
  warnings: Partial<Record<RunStep, string>>;
  /** "Try again" on the run itself (F19). */
  retryable: boolean;
  /** The run needs its posting's text (F10, F47). */
  fetchFailed: boolean;
  /** What its X does (F48, F26). */
  stop: "remove" | "cancel" | null;
}

/** What a card says about its resume. */
export type CardState =
  | "waiting to fetch"
  | "fetching the posting"
  | "waiting"
  | "running"
  | "needs the posting's text"
  | "failed"
  | "cancelled"
  | "draft"
  | "ready"
  | "has problems";

/**
 * The status colours (F35, F60, F62): running, fetching and ready green; blue while it waits for
 * the user (a draft to review, or the posting's text to paste); sky while it waits in a queue;
 * failed and has problems red; cancelled grey.
 */
export type CardTone = "green" | "blue" | "sky" | "red" | "neutral";

/**
 * What a resume can do: remove a link of the fetch queue, cancel a waiting run, try it again,
 * paste the posting's text, view the PDF in place of the page's details (F71), or regenerate a
 * done one (F64). The
 * running run is cancelled with the X next to its running step instead (F48).
 */
export type CardAction = "remove" | "cancel" | "try-again" | "paste" | "view-pdf" | "regenerate";

/** One card of the list. */
export interface ResumeCard {
  /** The application's ID, or the run's for a run without an application. */
  key: string;
  applicationId?: string;
  /** The run in memory the card shows: its application's latest. */
  runId?: string;
  kind?: RunKind;
  /**
   * The run's kind as a small label, while it is in memory: "Try again", "Verify again", "Fix and
   * verify again" (F68), "Regenerate", or the redo of a step (F79).
   */
  label?: RunLabel;
  title?: string;
  company?: string;
  /** The posting's link, which the card shows while the title isn't known (F46). */
  url?: string;
  /** job.md's `fetched_at`, the application's date (F50). */
  date?: string;
  state: CardState;
  tone: CardTone;
  /** Its run is fetching, waiting or running, so the main screen follows its stream. */
  active: boolean;
  /** Why its run failed. */
  error?: string;
  /** The steps its run went through and their warnings, while it is in memory (F30, F40, decision 5). */
  steps: RunStepState[];
  warnings: Partial<Record<RunStep, string>>;
  /** The resume's actions, the main one first. */
  actions: CardAction[];
  /** The main action, highlighted; null when there is none. */
  main: CardAction | null;
  /**
   * Where "Paste the text" sends the text: to the card's run, which moves on with it (F48), or
   * to its application, when no run of it is in memory (after a restart).
   */
  pasteTo?: "run" | "application";
}

const KIND_LABELS = {
  retry: "Try again",
  verify: "Verify again",
  fix: "Fix and verify again",
  regenerate: "Regenerate",
  "redo-analysis": "Redo the analysis",
  "restart-analysis": "Restart from the analysis",
  "redo-resume": "Redo the resume",
  "redo-review": "Redo the review",
  "restart-review": "Restart from the review",
  "redo-fix": "Redo the fix",
  "restart-fix": "Restart from the fix",
} as const satisfies Partial<Record<RunKind, string>>;

/** A run kind's label: every kind but a new application's and an approved skill's has one. */
export type RunLabel = (typeof KIND_LABELS)[keyof typeof KIND_LABELS];

const kindLabel = (kind: RunKind): RunLabel | undefined => (kind in KIND_LABELS ? KIND_LABELS[kind as keyof typeof KIND_LABELS] : undefined);

/** The order of the actions after the main one. */
const ACTION_ORDER: CardAction[] = ["remove", "cancel", "try-again", "paste", "view-pdf", "regenerate"];

const isActive = (run: HomeRun | undefined) => run?.status === "fetching" || run?.status === "queued" || run?.status === "running";

/** One card, from its application's files (if it has an application) and its latest run in memory. */
function deriveCard(key: string, app: ApplicationSummary | undefined, run: HomeRun | undefined): ResumeCard {
  const active = isActive(run);
  const hasProblems = (app?.problems.length ?? 0) > 0;
  const finished = app?.finished ?? false;

  let state: CardState;
  let tone: CardTone;
  if (run && active) {
    state = run.status === "running" ? "running" : run.status === "queued" ? "waiting" : waitingToFetch(run) ? "waiting to fetch" : "fetching the posting";
    tone = run.status === "queued" || state === "waiting to fetch" ? "sky" : "green";
  } else if (hasProblems) {
    [state, tone] = ["has problems", "red"];
  } else if (finished) {
    state = app?.resumeStatus ?? "draft";
    tone = state === "ready" ? "green" : "blue";
  } else if (run?.status === "failed") {
    [state, tone] = run.fetchFailed ? ["needs the posting's text", "blue"] : ["failed", "red"];
  } else {
    // Cancelled, or not in memory any more: nothing restarts by itself after a restart (F50).
    [state, tone] = ["cancelled", "neutral"];
  }

  const applicationId = app?.id ?? run?.applicationId;
  const usable = !active && !hasProblems;
  const needsText = usable && !finished && (run ? run.fetchFailed : app ? !app.hasText : false);
  const can = new Set<CardAction>();
  if (run?.stop && run.status !== "running") can.add(run.stop);
  // Fetching is off (F61): a resume without its posting's text is never tried again, which would
  // fetch its link; its text is pasted instead. An Indeed link was never requested anyway (F47).
  if (usable && !finished && !needsText && (app ? true : run?.retryable === true)) can.add("try-again");
  if (needsText) can.add("paste");
  // A done resume can always be printed, whatever verification found (Art. VI.7, F66).
  if (finished && !hasProblems) can.add("view-pdf");
  // A done resume is written again from the current profile, never while a run of it waits or works (F64).
  if (finished && usable) can.add("regenerate");

  const main = mainAction(state, can, finished);
  const actions = [...(main ? [main] : []), ...ACTION_ORDER.filter((action) => can.has(action) && action !== main)];
  const label = run ? kindLabel(run.kind) : undefined;
  return {
    key,
    ...(applicationId === undefined ? {} : { applicationId }),
    ...(run ? { runId: run.runId, kind: run.kind } : {}),
    ...(label ? { label } : {}),
    ...known({
      title: app?.title ?? run?.title,
      company: app?.company ?? run?.company,
      url: app?.url ?? run?.url,
      date: app?.date,
      error: run?.error,
    }),
    state,
    tone,
    active,
    steps: run?.steps ?? [],
    warnings: run?.warnings ?? {},
    actions,
    main,
    ...(can.has("paste") ? { pasteTo: run?.fetchFailed ? "run" : "application" } : {}),
  };
}

/**
 * The main action of a resume, as decided for the home table's rows (F26), without Open,
 * Archive, Restore and Delete (F55, F56): a link waiting to fetch or being fetched is removed, a
 * run waiting for the model is cancelled, and so is an Indeed link that needs its text; a
 * finished application shows its PDF (F71); a failed fetch, a failed generation and a
 * cancelled run are tried again, or get their text pasted when they can't be tried again. A
 * resume with problems has none: its page names the files.
 */
function mainAction(state: CardState, can: ReadonlySet<CardAction>, finished: boolean): CardAction | null {
  const first = (...actions: CardAction[]) => actions.find((action) => can.has(action)) ?? null;
  if (state === "has problems") return null;
  if (can.has("remove") || can.has("cancel")) return first("remove", "cancel");
  if (finished) return first("view-pdf");
  return first("try-again", "paste");
}

/** Only the values that are known. */
function known<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Partial<T>;
}

/** Milliseconds of an ISO time, or null when it is missing or not a time. */
function time(iso: string | undefined): number | null {
  const parsed = iso === undefined ? NaN : Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * The list of a profile's resumes (F55), grouped by state (F73): running or fetching the posting,
 * waiting or waiting to fetch, needs the posting's text, failed, has problems, draft, ready, then
 * cancelled. `runs` are the profile's runs as the registry orders them (`runsOf`: the running
 * one, the waiting ones in order, the fetch queue in fetch order, then the ended ones, latest
 * first), without the archived ones.
 *
 * Within a state, the cards without a date (`fetched_at`: links waiting or being fetched, failed
 * fetches, Indeed links still without their text) come first: those with a run in memory, newest
 * added first (the fetch queue's last link first, then the other runs in the registry's order),
 * then those without one, by key. Then the others, newest `fetched_at` first, by key when two are
 * equal.
 */
export function resumeList(applications: readonly ApplicationSummary[], runs: readonly HomeRun[]): ResumeCard[] {
  const keyOf = (run: HomeRun) => run.applicationId ?? run.runId;
  const latest = new Map<string, HomeRun>();
  // The first of each key is its latest: the running one, then the waiting one, then the latest ended.
  for (const run of runs) if (!latest.has(keyOf(run))) latest.set(keyOf(run), run);
  const apps = new Map(applications.map((app) => [app.id, app]));
  const keys = new Set([...apps.keys(), ...latest.keys()]);
  const position = new Map(runs.map((run, index) => [run.runId, index]));
  const cards = [...keys].map((key) => ({ card: deriveCard(key, apps.get(key), latest.get(key)), run: latest.get(key) }));
  return cards.sort((a, b) => compare(a, b, position)).map(({ card }) => card);
}

type Sorted = { card: ResumeCard; run?: HomeRun };

/** Where each state's cards sit in the list (F73), lowest first; states with the same rank share a group. */
const STATE_RANK: Record<CardState, number> = {
  running: 0,
  "fetching the posting": 0,
  waiting: 1,
  "waiting to fetch": 1,
  "needs the posting's text": 2,
  failed: 3,
  "has problems": 4,
  draft: 5,
  ready: 6,
  cancelled: 7,
};

function compare(a: Sorted, b: Sorted, position: ReadonlyMap<string, number>): number {
  return STATE_RANK[a.card.state] - STATE_RANK[b.card.state] || compareWithinState(a, b, position);
}

/** The order within one state: undated cards first, then newest `fetched_at` first. */
function compareWithinState(a: Sorted, b: Sorted, position: ReadonlyMap<string, number>): number {
  const [x, y] = [time(a.card.date), time(b.card.date)];
  if (x === null && y === null) {
    const [ra, rb] = [undatedRank(a, position), undatedRank(b, position)];
    return ra === rb ? a.card.key.localeCompare(b.card.key) : ra - rb;
  }
  if (x === null) return -1;
  if (y === null) return 1;
  return y - x || a.card.key.localeCompare(b.card.key);
}

/** Where an undated card sits: the fetch queue newest added first, then the other runs in order, then the cards with no run. */
function undatedRank({ run }: Sorted, position: ReadonlyMap<string, number>): number {
  if (!run) return Infinity;
  const index = position.get(run.runId) ?? 0;
  return run.status === "fetching" ? -index - 1 : position.size + index;
}
