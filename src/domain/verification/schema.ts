import { z } from "zod";
import type { ResumeFile } from "../resume/schema";

// verification.md frontmatter: what the checks found in resume.md and what the user
// dismissed (constitution Art. II.5, IV.5).

const text = z.string().min(1, "must not be empty");
const timestamp = z.iso.datetime({ offset: true, error: "must be an ISO date-time, e.g. 2026-11-09T14:02:11Z" });

export const failureSchema = z.looseObject({
  /** Which check found it: the code checks (F15) or the model review (F17). */
  check: z.enum(["deterministic", "review"]),
  /** The resume field, e.g. `experience[0].bullets[1]`. */
  where: text,
  /** The resume text that failed. */
  claim: text,
  /** A model review finding's quote: the words of the claim the profile doesn't support (F67). */
  quote: text.optional(),
  problem: text,
  /** True once the user dismissed it as a false alarm. */
  dismissed: z.boolean(),
});

/** One change the model's fix made to the resume (Art. II.5, F68). */
export const fixSchema = z.looseObject({
  /** The failure's place, e.g. `experience[0].bullets[1]`. */
  where: text,
  /** What verification found there. */
  problem: text,
  /** The resume's text there before the fix. */
  before: text,
  /** Its text after the fix; absent when the line was removed. */
  after: text.optional(),
  fixed_at: timestamp,
  model: text,
});

export const verificationSchema = z.looseObject({
  /** When the deterministic checks last ran. */
  checked_at: timestamp,
  /**
   * The last model review; `current` turns false when resume.md changes after it. `dropped` counts
   * its findings whose quote wasn't in the claim they named, written only when there were any (F67).
   */
  review: z
    .looseObject({
      reviewed_at: timestamp,
      model: text,
      current: z.boolean(),
      dropped: z.number().int("must be a whole number").min(1, "must be at least 1").optional(),
    })
    .optional(),
  failures: z.array(failureSchema),
  /** What the model's fixes changed while this resume is current, oldest first (F68). */
  fixes: z.array(fixSchema).optional(),
});

export type Failure = z.infer<typeof failureSchema>;
export type Fix = z.infer<typeof fixSchema>;
export type Verification = z.infer<typeof verificationSchema>;

/**
 * A resume is ready when the model review covers its current content and every failure is fixed
 * or dismissed (Art. II.5, VI.7; F24). Its pending implied skills don't keep it a draft: they
 * wait on the home page, left out of the resume until approved (Art. II.3, F63).
 */
export function resumeStatus(verification: Verification | null): ResumeFile["status"] {
  const verified = verification?.review?.current === true && verification.failures.every((f) => f.dismissed);
  return verified ? "ready" : "draft";
}
