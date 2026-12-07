import { z } from "zod";
import { type LlmClient, type LlmRequest } from "../../ports/llm-client";
import { generateWithWarning } from "./llm";
import { languageName } from "../../domain/job-application/languages";
import type { Profile } from "../../domain/profile/profile";
import { profileFilesForModel } from "../../domain/profile/rejected";
import { buildReviewResumePrompt, reviewResumeSystem } from "../prompts/review-resume";
import type { ResumeFile } from "../../domain/resume/schema";
import { resumeClaims } from "../../domain/verification/claims";
import { quoteInClaim } from "../../domain/verification/quote";
import type { Failure, Verification } from "../../domain/verification/schema";

/**
 * Shape of the model's reply. It can only point at claims that are in the resume, and quotes the
 * words of each that the profile doesn't support (F67).
 */
export function reviewReplySchema(claimIds: [string, ...string[]]) {
  return z.object({
    unsupported: z.array(z.object({ id: z.enum(claimIds), quote: z.string(), problem: z.string().min(1) })),
  });
}

export interface ReviewResumeInput {
  llm: LlmClient;
  profile: Profile;
  resume: ResumeFile;
  now: () => Date;
  onProgress?: LlmRequest<unknown>["onProgress"];
  /** Called before the model call when the prompt takes more than half of the context window (F40). */
  onWarning?: (message: string) => void;
  signal?: AbortSignal;
}

/**
 * Pipeline step 5, model part: lists the claims the profile doesn't support (Art. II.5, F17). A
 * finding whose quote isn't in the claim it names is the model's error: it is dropped and counted
 * in the review's `dropped` (F67).
 */
export async function reviewResume({ llm, profile, resume, now, onProgress, onWarning, signal }: ReviewResumeInput): Promise<{
  review: NonNullable<Verification["review"]>;
  failures: Failure[];
}> {
  const claims = resumeClaims(resume, resume.inferences);
  const ids = claims.map((claim) => claim.where) as [string, ...string[]];

  const reply = await generateWithWarning(
    llm,
    {
      system: reviewResumeSystem({ code: resume.language, name: languageName(resume.language) }),
      prompt: buildReviewResumePrompt(profileFilesForModel(profile), claims),
      schema: reviewReplySchema(ids),
      temperature: 0.1,
      onProgress,
      signal,
    },
    onWarning,
  );

  const text = new Map(claims.map((claim) => [claim.where, claim.text]));
  const kept = reply.unsupported.filter(({ id, quote }) => quoteInClaim(quote, text.get(id) ?? ""));
  const dropped = reply.unsupported.length - kept.length;
  return {
    review: { reviewed_at: now().toISOString(), model: llm.model, current: true, ...(dropped > 0 ? { dropped } : {}) },
    failures: kept.map(({ id, quote, problem }) => ({
      check: "review" as const,
      where: id,
      claim: text.get(id) ?? id,
      quote: quote.trim(),
      problem,
      dismissed: false,
    })),
  };
}
