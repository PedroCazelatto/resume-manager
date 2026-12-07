import { jobSummary } from "../../domain/job-application/job";
import { jobSchema } from "../../domain/job-application/schemas";
import { type LlmClient, type LlmProgress } from "../../ports/llm-client";
import { stopIfCancelled } from "./llm";
import { patchFrontmatter, stringifyFrontmatter } from "../../domain/shared/markdown/frontmatter";
import { validateMarkdownFile } from "../../domain/shared/markdown/validate";
import type { Profile } from "../../domain/profile/profile";
import { resumeFileSchema, type ResumeFile } from "../../domain/resume/schema";
import { checkResume } from "../../domain/verification/checks";
import { resumeStatus, verificationSchema, type Verification } from "../../domain/verification/schema";
import { withFixes, withFullVerification } from "../../domain/verification/update";
import { fixResume } from "./fix-resume";
import { reviewResume } from "./review-resume";
import type { RunEvent, RunStep } from "../../domain/run/events";
import type { ApplicationFiles } from "./run";

// Pipeline step 5 (Art. II.5, VI.5): both checks, and the model's fix of what they found, then
// both checks again (F68). "Verify again" and "Fix and verify again" run it on the saved resume;
// the model review can take minutes, so each is a run of its own in the queue (F42).

export interface VerifyInput {
  llm: LlmClient;
  profile: Profile;
  files: Pick<ApplicationFiles, "read" | "add" | "replace">;
  /** The application whose resume is verified. */
  id: string;
  now: () => Date;
  send: (event: RunEvent) => void;
  /** Aborted when the user cancels the run (F32). */
  signal?: AbortSignal;
}

const openFailures = (verification: Verification | null) => verification?.failures.filter((f) => !f.dismissed).length ?? 0;

/**
 * Verifies the resume and fixes it once. With failures already open, the model fixes them, then
 * both checks run again. Otherwise both checks run, and only when they find open failures does the
 * model fix them and both checks run again. The second verification never fixes again. Every
 * write keeps the files' unknown fields (Art. IV.7) and the resume's status follows (Art. II.5).
 */
export async function verifyAndFix(input: VerifyInput, resume: ResumeFile, previous: Verification | null): Promise<void> {
  const { llm, profile, files, id, now, send, signal } = input;
  const step = (name: RunStep, status: "running" | "done") => send({ type: "step", step: name, status });
  const progress = (name: RunStep) => (p: LlmProgress) => send({ type: "progress", step: name, ...p });
  const warning = (name: RunStep) => (message: string) => send({ type: "warning", step: name, message });

  async function saveVerification(verification: Verification) {
    const source = await files.read(id, "verification.md");
    if (source === null) await files.add(id, "verification.md", stringifyFrontmatter(verification));
    else await files.replace(id, "verification.md", patchFrontmatter(source, verification));
  }

  /** Writes the fields of resume.md that changed, and its status; the file's other fields stay. */
  async function saveResume(before: ResumeFile, after: ResumeFile): Promise<void> {
    const changed = Object.fromEntries(
      Object.entries(after).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof ResumeFile])),
    );
    if (Object.keys(changed).length === 0) return;
    const source = (await files.read(id, "resume.md")) ?? stringifyFrontmatter(before);
    await files.replace(id, "resume.md", patchFrontmatter(source, changed));
  }

  async function verify(current: ResumeFile, before: Verification | null, again: boolean) {
    const [check, review] = again ? (["check-again", "review-again"] as const) : (["check", "review"] as const);
    stopIfCancelled(signal);
    step(check, "running");
    const checkedAt = now().toISOString();
    const found = checkResume(profile, current);
    step(check, "done");

    stopIfCancelled(signal);
    step(review, "running");
    const reviewed = await reviewResume({
      llm,
      profile,
      resume: current,
      now,
      onProgress: progress(review),
      onWarning: warning(review),
      signal,
    });
    const verification = withFullVerification(before, [...found, ...reviewed.failures], checkedAt, reviewed.review);
    await saveVerification(verification);
    const checked = { ...current, status: resumeStatus(verification) };
    await saveResume(current, checked);
    step(review, "done");
    return { resume: checked, verification };
  }

  async function fix(current: ResumeFile, before: Verification) {
    stopIfCancelled(signal);
    step("fix", "running");
    const fixed = await fixResume({
      llm,
      profile,
      resume: current,
      failures: before.failures,
      now,
      onProgress: progress("fix"),
      onWarning: warning("fix"),
      signal,
    });
    // Cancelling during the fix leaves resume.md as it was.
    stopIfCancelled(signal);
    let verification = before;
    let resume = current;
    if (fixed.fixes.length > 0) {
      verification = withFixes(before, fixed.fixes);
      resume = { ...fixed.resume, status: resumeStatus(verification) };
      // The fixes are recorded before resume.md changes, so nothing is fixed silently (Art. II.5).
      await saveVerification(verification);
      await saveResume(current, resume);
    }
    step("fix", "done");
    return { resume, verification };
  }

  let state = { resume, verification: previous };
  if (openFailures(state.verification) === 0) {
    state = await verify(state.resume, state.verification, false);
    if (openFailures(state.verification) === 0) return;
  }
  const fixed = await fix(state.resume, state.verification!);
  await verify(fixed.resume, fixed.verification, true);
}

/**
 * "Verify again" and "Fix and verify again" (F68): verifies the saved resume and fixes it once,
 * as `verifyAndFix` says, and updates verification.md and the resume's status.
 */
export async function verifyApplication(input: VerifyInput): Promise<string> {
  const { files, id, send } = input;
  const resumeSource = await files.read(id, "resume.md");
  if (resumeSource === null) throw new Error("This application has no resume yet.");
  const saved = validateMarkdownFile(resumeFileSchema, "resume.md", resumeSource);
  if (!saved.ok) throw new Error("resume.md has problems. Fix the file first.");

  const verificationSource = await files.read(id, "verification.md");
  const previous =
    verificationSource === null ? null : validateMarkdownFile(verificationSchema, "verification.md", verificationSource);
  if (previous && !previous.ok) throw new Error("verification.md has problems. Fix the file first.");

  // Only to name the application when the run ends (F38); verifying doesn't need job.md.
  const jobSource = await files.read(id, "job.md");
  const job = jobSource === null ? null : validateMarkdownFile(jobSchema, "job.md", jobSource);
  send({ type: "saved", id, ...(job?.ok ? { job: jobSummary(job.data) } : {}) });

  await verifyAndFix(input, saved.data, previous?.data ?? null);

  send({ type: "done", id });
  return id;
}
