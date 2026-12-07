import type { JobSummary } from "../job-application/job";

// What a run tells as it goes (Art. V.8): the steps of the pipeline and its events. They are part
// of the run's model, so the run queue and the list of resumes read them without depending on
// the use cases that send them (Art. V.3).

/**
 * `fetch` happens in the fetch queue, before the pipeline starts (F10). `fix`, `check-again` and
 * `review-again` run only when verification found failures: the model fixes them, then both
 * checks run again (F68).
 */
export type RunStep = "fetch" | "analyse" | "save" | "tailor" | "check" | "review" | "fix" | "check-again" | "review-again";

/** What the model is doing in a step: thinking or writing, with the tokens received in that phase so far. */
export interface ModelProgress {
  phase: "thinking" | "writing";
  /** Tokens received in this phase so far. */
  tokens: number;
}

export type RunEvent =
  /** `at` is when the run registry recorded it, which times the step (F59); the pipeline sends none. */
  | { type: "step"; step: RunStep; status: "running" | "done"; at?: number }
  /** The model is thinking or writing in this step (Art. V.8). */
  | ({ type: "progress"; step: RunStep } & ModelProgress)
  /** The step's prompt may not leave room for the reply; the run continues (F40). */
  | { type: "warning"; step: RunStep; message: string }
  /**
   * The application folder exists from here on, even if a later step fails. The job's title,
   * company, company website and platform come along when job.md gives them (F38, F46).
   */
  | { type: "saved"; id: string; job?: JobSummary }
  | { type: "done"; id: string }
  | { type: "error"; message: string };
