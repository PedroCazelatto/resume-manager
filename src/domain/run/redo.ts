import type { ApplicationFile } from "../job-application/folder";
import type { RunStep } from "./events";

// Redoing a step of a resume (Art. VI, F79): "Redo" runs that step again alone, "Restart from
// here" runs it and every step after it, both from the application's current files and the
// current profile. The files a redo replaces are moved into the application's next archive/<NN>/
// before it writes its own. These functions only name the runs and the files; the run does the work.

/**
 * The steps a redo starts from: the fit/gap analysis (pipeline steps 2–3), the resume (step 4),
 * the model review (step 5) and the model's fix of what verification found (F68). The code
 * checks have no redo of their own: they are plain code, with no model.
 */
export type RedoStep = "analysis" | "resume" | "review" | "fix";

export interface Redo {
  step: RedoStep;
  /** "Restart from here": the steps after it run too. Otherwise "Redo": that step alone. */
  after: boolean;
}

export const REDO_STEPS: readonly RedoStep[] = ["analysis", "resume", "review", "fix"];

/**
 * The run kind of each redo. The resume's "Restart from here" is "Regenerate", which writes the
 * resume and verifies it again, keeping the analysis (Art. VI).
 */
export type RedoKind =
  | "redo-analysis"
  | "restart-analysis"
  | "redo-resume"
  | "redo-review"
  | "restart-review"
  | "redo-fix"
  | "restart-fix";

const KINDS: Record<RedoStep, { alone: RedoKind; after: RedoKind | "regenerate" }> = {
  analysis: { alone: "redo-analysis", after: "restart-analysis" },
  resume: { alone: "redo-resume", after: "regenerate" },
  review: { alone: "redo-review", after: "restart-review" },
  fix: { alone: "redo-fix", after: "restart-fix" },
};

/** A redo as a request's body names it, `{ step, after }`, or null when it names none. */
export function readRedo(body: unknown): Redo | null {
  if (typeof body !== "object" || body === null) return null;
  const { step, after } = body as Record<string, unknown>;
  if (!REDO_STEPS.includes(step as RedoStep) || typeof after !== "boolean") return null;
  return { step: step as RedoStep, after };
}

/** The run kind that does a redo. */
export function redoKind(redo: Redo): RedoKind | "regenerate" {
  return redo.after ? KINDS[redo.step].after : KINDS[redo.step].alone;
}

/** The redo a run kind does, or null for a run that isn't one. "Regenerate" redoes the resume and verifies it. */
export function redoOf(kind: string): Redo | null {
  for (const step of REDO_STEPS) {
    if (KINDS[step].alone === kind) return { step, after: false };
    if (KINDS[step].after === kind) return { step, after: true };
  }
  return null;
}

/**
 * The files a redo replaces, which it moves into the next archive/<NN>/ before writing its own
 * (Art. IV.3, VI). A redone analysis alone leaves the resume and its verification as they are; a
 * new resume makes its verification start again; a redone review replaces the verification; the
 * model's fix changes the resume and records its changes in the verification.
 */
export function redoFiles(redo: Redo): ApplicationFile[] {
  switch (redo.step) {
    case "analysis":
      return redo.after ? ["analysis.md", "resume.md", "verification.md"] : ["analysis.md"];
    case "resume":
    case "fix":
      return ["resume.md", "verification.md"];
    case "review":
      return ["verification.md"];
  }
}

/** What a redo needs of an application's saved files. */
export interface RedoFiles {
  analysis: boolean;
  resume: boolean;
  /** The verification's failures that aren't dismissed; 0 without verification.md. */
  openFailures: number;
}

/**
 * Why a redo can't start on these files, or null when it can: the analysis needs `analysis.md`,
 * the resume needs it too, since the resume is written from it, the review needs `resume.md`, and
 * the fix needs a failure that isn't dismissed. Whether a run of the application waits or works,
 * or one of its files has problems, is checked apart.
 */
export function redoRefusal(redo: Redo, files: RedoFiles): string | null {
  if (redo.step === "analysis") return files.analysis ? null : "This application has no analysis yet.";
  if (!files.resume) return "This application has no resume yet.";
  if (redo.step === "resume" && !files.analysis) return "This application has no analysis to write the resume from.";
  if (redo.step === "fix" && files.openFailures === 0) return "Verification has no open problems to fix.";
  return null;
}

/** The rows of a resume's Resume card (F79): steps of a run, which the card names as the top area does. */
export type ResumeCardRow = Extract<RunStep, "tailor" | "check" | "review" | "fix">;

/** What a resume's Resume card shows of one step: whether its output is saved, and its redo, if any. */
export interface ResumeCardStep {
  row: ResumeCardRow;
  /** Its output is saved: the card shows "✓". */
  done: boolean;
  /** The step its buttons redo; null for the code checks, which have no buttons. */
  redo: RedoStep | null;
  /** Its buttons are offered: the fix's only while a failure is open. */
  offered: boolean;
}

/** What the Resume card reads of the verification: whether its review is current, and how many fixes it records. */
export interface SavedVerification {
  reviewCurrent: boolean;
  fixes: number;
  openFailures: number;
}

/**
 * The Resume card's rows, once `resume.md` is saved (F79): the resume, written; the code checks,
 * run once `verification.md` exists; the model review, done while it covers the current content;
 * the model's fix, done once it recorded a change. `verification` is null without
 * `verification.md`.
 */
export function resumeCardSteps(verification: SavedVerification | null): ResumeCardStep[] {
  return [
    { row: "tailor", done: true, redo: "resume", offered: true },
    { row: "check", done: verification !== null, redo: null, offered: false },
    { row: "review", done: verification?.reviewCurrent === true, redo: "review", offered: true },
    { row: "fix", done: (verification?.fixes ?? 0) > 0, redo: "fix", offered: (verification?.openFailures ?? 0) > 0 },
  ];
}
