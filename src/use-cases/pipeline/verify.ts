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
import { withChecks, withFixes, withFullVerification } from "../../domain/verification/update";
import { redoFiles, type Redo } from "../../domain/run/redo";
import { fixResume } from "./fix-resume";
import { reviewResume } from "./review-resume";
import type { RunEvent, RunStep } from "../../domain/run/events";
import { once, type ApplicationFiles } from "./run";

// Pipeline step 5 (Art. II.5, VI.5): both checks, and the model's fix of what they found, then
// both checks again (F68). "Verify again" and "Fix and verify again" run it on the saved resume;
// the model review can take minutes, so each is a run of its own in the queue (F42). The review
// and the fix can also be redone, alone or with the steps after them (F79).

export interface VerifyInput {
  llm: LlmClient;
  profile: Profile;
  files: ApplicationFiles;
  /** The application whose resume is verified. */
  id: string;
  now: () => Date;
  send: (event: RunEvent) => void;
  /** Aborted when the user cancels the run (F32). */
  signal?: AbortSignal;
}

const openFailures = (verification: Verification | null) => verification?.failures.filter((f) => !f.dismissed).length ?? 0;

type State = { resume: ResumeFile; verification: Verification };

/**
 * The verification's steps on one application. `beforeWrite` runs before every write: a redo
 * archives the files it replaces there, the first time (F79). Verification writes
 * verification.md first, then resume.md, so a file the redo archived is written again at once.
 * Every write keeps the files' unknown fields (Art. IV.7) and the resume's status follows (Art. II.5).
 */
function verificationSteps(input: VerifyInput, beforeWrite: () => Promise<void>) {
  const { llm, profile, files, id, now, send, signal } = input;
  const step = (name: RunStep, status: "running" | "done") => send({ type: "step", step: name, status });
  const progress = (name: RunStep) => (p: LlmProgress) => send({ type: "progress", step: name, ...p });
  const warning = (name: RunStep) => (message: string) => send({ type: "warning", step: name, message });

  async function saveVerification(verification: Verification) {
    await beforeWrite();
    const source = await files.read(id, "verification.md");
    if (source === null) await files.add(id, "verification.md", stringifyFrontmatter(verification));
    else await files.replace(id, "verification.md", patchFrontmatter(source, verification));
  }

  /**
   * Writes the fields of resume.md that changed, and its status; the file's other fields stay.
   * Once a redo archived it, the whole resume is written again.
   */
  async function saveResume(before: ResumeFile, after: ResumeFile): Promise<void> {
    await beforeWrite();
    const source = await files.read(id, "resume.md");
    if (source === null) {
      await files.add(id, "resume.md", stringifyFrontmatter(after));
      return;
    }
    const changed = Object.fromEntries(
      Object.entries(after).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof ResumeFile])),
    );
    if (Object.keys(changed).length > 0) await files.replace(id, "resume.md", patchFrontmatter(source, changed));
  }

  /** Both checks; the code checks' failures and the review's findings replace every failure. */
  async function verify(current: ResumeFile, before: Verification | null, again: boolean): Promise<State> {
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

  /** The model's fix of the open failures; without a change, nothing is written. */
  async function fix(current: ResumeFile, before: Verification): Promise<State & { changed: boolean }> {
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
    return { resume, verification, changed: fixed.fixes.length > 0 };
  }

  /**
   * The code checks alone, which run every time resume.md is saved (Art. II.5): their failures
   * replace the code checks' earlier ones, and the review stops being current.
   */
  async function check(current: ResumeFile, before: Verification | null, name: "check" | "check-again"): Promise<State> {
    stopIfCancelled(signal);
    step(name, "running");
    const verification = withChecks(before, checkResume(profile, current), now().toISOString(), true);
    await saveVerification(verification);
    const checked = { ...current, status: resumeStatus(verification) };
    await saveResume(current, checked);
    step(name, "done");
    return { resume: checked, verification };
  }

  return { verify, fix, check };
}

const noWrite = async () => {};

/**
 * Verifies the resume and fixes it once. With failures already open, the model fixes them, then
 * both checks run again. Otherwise both checks run, and only when they find open failures does the
 * model fix them and both checks run again. The second verification never fixes again.
 * `fromReview` starts with both checks even while failures are open ("Restart from" the review,
 * F79). `beforeWrite` runs before each write, as `verificationSteps` says.
 */
export async function verifyAndFix(
  input: VerifyInput,
  resume: ResumeFile,
  previous: Verification | null,
  { beforeWrite = noWrite, fromReview = false }: { beforeWrite?: () => Promise<void>; fromReview?: boolean } = {},
): Promise<void> {
  const { verify, fix } = verificationSteps(input, beforeWrite);
  let state = { resume, verification: previous };
  if (fromReview || openFailures(state.verification) === 0) {
    state = await verify(state.resume, state.verification, false);
    if (openFailures(state.verification) === 0) return;
  }
  const fixed = await fix(state.resume, state.verification!);
  await verify(fixed.resume, fixed.verification, true);
}

/**
 * The code checks alone, on a resume just written ("Redo" of the resume, F79) or just fixed:
 * the model review isn't current afterwards, so the resume stays a draft (Art. II.5).
 */
export async function checkOnly(
  input: VerifyInput,
  resume: ResumeFile,
  previous: Verification | null,
  name: "check" | "check-again",
): Promise<void> {
  await verificationSteps(input, noWrite).check(resume, previous, name);
}

/**
 * "Verify again" and "Fix and verify again" (F68): verifies the saved resume and fixes it once,
 * as `verifyAndFix` says, and updates verification.md and the resume's status.
 */
export async function verifyApplication(input: VerifyInput): Promise<string> {
  const { files, id, send } = input;
  const { resume, previous } = await readSaved(input);
  send({ type: "saved", id, ...(await jobOf(files, id)) });

  await verifyAndFix(input, resume, previous);

  send({ type: "done", id });
  return id;
}

/**
 * The redo of the model review or the model's fix on the saved resume (F79). The review alone
 * runs both checks; restarting from it also fixes what they find and verifies again, as "Verify
 * again" does. The fix alone fixes the open failures, then the code checks run, since resume.md
 * changed; restarting from it verifies again, as "Fix and verify again" does. The files the redo
 * replaces are archived just before its first write, once the model has answered; a redo that
 * writes nothing archives nothing. Earlier dismissals and fixes carry over.
 */
export async function redoVerification(input: VerifyInput, redo: Redo & { step: "review" | "fix" }): Promise<string> {
  const { files, id, send } = input;
  const { resume, previous } = await readSaved(input);
  send({ type: "saved", id, ...(await jobOf(files, id)) });
  const beforeWrite = once(() => files.archive(id, redoFiles(redo)));

  if (redo.step === "review" && redo.after) {
    await verifyAndFix(input, resume, previous, { beforeWrite, fromReview: true });
  } else if (redo.step === "review") {
    await verificationSteps(input, beforeWrite).verify(resume, previous, false);
  } else {
    if (openFailures(previous) === 0) throw new Error("Verification has no open problems to fix.");
    if (redo.after) {
      await verifyAndFix(input, resume, previous, { beforeWrite });
    } else {
      const steps = verificationSteps(input, beforeWrite);
      const fixed = await steps.fix(resume, previous!);
      if (fixed.changed) await steps.check(fixed.resume, fixed.verification, "check-again");
    }
  }

  send({ type: "done", id });
  return id;
}

/** The saved resume and its verification, refused when either has problems (Art. IV.6). */
async function readSaved({ files, id }: VerifyInput): Promise<{ resume: ResumeFile; previous: Verification | null }> {
  const resumeSource = await files.read(id, "resume.md");
  if (resumeSource === null) throw new Error("This application has no resume yet.");
  const saved = validateMarkdownFile(resumeFileSchema, "resume.md", resumeSource);
  if (!saved.ok) throw new Error("resume.md has problems. Fix the file first.");
  const verificationSource = await files.read(id, "verification.md");
  const previous =
    verificationSource === null ? null : validateMarkdownFile(verificationSchema, "verification.md", verificationSource);
  if (previous && !previous.ok) throw new Error("verification.md has problems. Fix the file first.");
  return { resume: saved.data, previous: previous?.data ?? null };
}

/** The job's summary, only to name the application when the run ends (F38); verifying doesn't need job.md. */
async function jobOf(files: VerifyInput["files"], id: string) {
  const jobSource = await files.read(id, "job.md");
  const job = jobSource === null ? null : validateMarkdownFile(jobSchema, "job.md", jobSource);
  return job?.ok ? { job: jobSummary(job.data) } : {};
}
