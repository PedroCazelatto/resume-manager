import { z } from "zod";
import { type LlmClient, type LlmRequest } from "../../ports/llm-client";
import { generateWithWarning } from "./llm";
import type { Profile } from "../../domain/profile/profile";
import { profileFilesForModel } from "../../domain/profile/rejected";
import {
  applyFixes,
  citedFiles,
  currentValue,
  fixTargets,
  ITEM_HEADERS,
  type FixAnswer,
  type FixTarget,
} from "../../domain/resume/fix";
import type { ResumeFile } from "../../domain/resume/schema";
import type { Failure, Fix } from "../../domain/verification/schema";
import { buildFixResumePrompt, FIX_RESUME_SYSTEM } from "../prompts/fix-resume";

const text = z.string().min(1);

function answerSchema(target: FixTarget, files: [string, ...string[]]): z.ZodType<FixAnswer> {
  switch (target.kind) {
    case "summary":
      return z.object({ value: text });
    case "sources":
      return z.object({ value: z.array(z.enum(files)).min(1) });
    case "item":
      return z.object({ remove: z.boolean(), value: ITEM_HEADERS[target.list].optional() });
    case "line":
    case "contact":
      return z.object({ remove: z.boolean(), value: text.optional() });
  }
}

/**
 * Shape of the model's reply: one answer for each place to fix, each with the schema of the
 * resume's field there. Anything else in the reply is dropped, so only those places change.
 */
export function fixReplySchema(targets: FixTarget[], files: [string, ...string[]]) {
  return z.object({ fixes: z.object(Object.fromEntries(targets.map((target) => [target.id, answerSchema(target, files)]))) });
}

export interface FixResumeInput {
  llm: LlmClient;
  profile: Profile;
  resume: ResumeFile;
  /** verification.md's failures; the dismissed ones are false alarms and are never fixed. */
  failures: Failure[];
  now: () => Date;
  onProgress?: LlmRequest<unknown>["onProgress"];
  /** Called before the model call when the prompt takes more than half of the context window (F40). */
  onWarning?: (message: string) => void;
  signal?: AbortSignal;
}

/**
 * The fix of pipeline step 5 (Art. II.5, VI.5; F68): one model call rewords each open failure's
 * place to what its cited files state, or removes it. It gets the whole profile, without the
 * rejected skills (decision 40), and not the posting: fixing is about truth, not fit. Answers the
 * fixed resume and every change it made; with nothing to fix, no model call is made.
 */
export async function fixResume({ llm, profile, resume, failures, now, onProgress, onWarning, signal }: FixResumeInput): Promise<{
  resume: ResumeFile;
  fixes: Fix[];
}> {
  const targets = fixTargets(resume, failures);
  if (targets.length === 0) return { resume, fixes: [] };

  const files = profileFilesForModel(profile);
  const entries = targets.map((target) => ({
    id: target.id,
    kind: target.kind,
    current: currentValue(resume, target),
    problems: [...new Set(target.failures.map((failure) => failure.problem))],
    quotes: target.failures.flatMap((failure) => (failure.quote ? [failure.quote] : [])),
    sources: citedFiles(resume, target),
  }));
  const reply = await generateWithWarning(
    llm,
    {
      system: FIX_RESUME_SYSTEM,
      prompt: buildFixResumePrompt(files, entries),
      schema: fixReplySchema(targets, files.map((file) => file.file) as [string, ...string[]]),
      temperature: 0.1,
      onProgress,
      signal,
    },
    onWarning,
  );

  const fixed = applyFixes(resume, targets, reply.fixes as Record<string, FixAnswer>);
  const fixedAt = now().toISOString();
  return { resume: fixed.resume, fixes: fixed.changes.map((change) => ({ ...change, fixed_at: fixedAt, model: llm.model })) };
}
