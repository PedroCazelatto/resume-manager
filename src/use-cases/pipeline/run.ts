import type { ApplicationFile } from "../../domain/job-application/folder";
import { jobDetails, jobSummary } from "../../domain/job-application/job";
import { hasPostingText } from "../../domain/job-application/job-file";
import { analysisSchema, jobSchema, type Job, type JobDetails } from "../../domain/job-application/schemas";
import type { RunEvent, RunStep } from "../../domain/run/events";
import { redoFiles, type Redo } from "../../domain/run/redo";
import { type LlmClient, type LlmProgress } from "../../ports/llm-client";
import { stopIfCancelled } from "./llm";
import { patchFrontmatter, stringifyFrontmatter } from "../../domain/shared/markdown/frontmatter";
import { validateMarkdownFile } from "../../domain/shared/markdown/validate";
import type { Profile } from "../../domain/profile/profile";
import { postingWithDetails } from "../prompts/posting";
import { resumeFileSchema } from "../../domain/resume/schema";
import type { ParseTemplateResult } from "../../domain/template/template";
import { analysePosting } from "./analyse-posting";
import { tailorResume } from "./tailor-resume";
import { checkOnly, verifyAndFix } from "./verify";

// One run of the pipeline (Art. VI), from the posting to the verified resume. Each step's
// output is saved; a step whose output file already exists is skipped (F19), unless the run
// redoes it (F79). A cancelled run stops its model call, or stops before the next step; what is
// saved stays (F32).

/**
 * The application files of the selected profile, as the run needs them. The folder and its job.md
 * exist before the run starts (F50).
 */
export interface ApplicationFiles {
  read(id: string, file: ApplicationFile): Promise<string | null>;
  add(id: string, file: ApplicationFile, content: string): Promise<void>;
  replace(id: string, file: ApplicationFile, content: string): Promise<void>;
  /** Moves these files of the application, those that exist, into its next archive/<NN>/ (Art. VI, F79). */
  archive(id: string, files: readonly ApplicationFile[]): Promise<void>;
}

/** Runs `work` the first time it is called, and does nothing after that. */
export function once(work: () => Promise<void>): () => Promise<void> {
  let done: Promise<void> | null = null;
  return () => (done ??= work());
}

export interface RunInput {
  llm: LlmClient;
  profile: Profile;
  files: ApplicationFiles;
  loadTemplate: (country: string) => Promise<ParseTemplateResult>;
  /** The template every new resume uses. */
  template: string;
  /**
   * The application the run works on. Its folder and job.md, with the posting's link and text,
   * were written before the model ran: when its link was fetched, or its text pasted (F50). A
   * step whose output file exists is skipped, so a retry continues where the application stopped.
   */
  start: { id: string };
  now: () => Date;
  send: (event: RunEvent) => void;
  /** Aborted when the user cancels the run (F32). */
  signal?: AbortSignal;
  /**
   * The redo of the analysis or the resume (F79): that step runs again although its output is
   * saved, alone or with the steps after it. The files it replaces are archived just before it
   * writes, once the model has answered, so a redo cancelled before that changes nothing.
   */
  redo?: Redo & { step: "analysis" | "resume" };
}

/** A saved file the run can't continue from; the user fixes or removes it (Art. IV.6). */
function invalid(file: string, problems: string[]): Error {
  return new Error(`${file} has problems: ${problems.join("; ")}`);
}

/** Runs the steps that have no saved output yet and returns the application's ID. */
export async function runApplication(input: RunInput): Promise<string> {
  const { llm, profile, files, send, now, signal, redo } = input;
  const step = (name: RunStep, status: "running" | "done") => send({ type: "step", step: name, status });
  const progress = (name: RunStep) => (p: LlmProgress) => send({ type: "progress", step: name, ...p });
  const warning = (name: RunStep) => (message: string) => send({ type: "warning", step: name, message });

  /** Pipeline steps 2–3 (F12): the details read from the posting's page are kept as they are (Art. VI.2). */
  async function analyse(posting: string, url: string, details: JobDetails | undefined) {
    stopIfCancelled(signal);
    step("analyse", "running");
    const analysed = await analysePosting({
      llm,
      profile,
      posting,
      url,
      details,
      now,
      onProgress: progress("analyse"),
      onWarning: warning("analyse"),
      signal,
    });
    step("analyse", "done");
    stopIfCancelled(signal);
    return analysed;
  }

  const { id } = input.start;
  // The files the redo replaces go into the archive before its first write, once (Art. VI).
  const beforeWrite = once(async () => {
    if (redo) await files.archive(id, redoFiles(redo));
  });
  const [jobSource, analysisSource] = await Promise.all([files.read(id, "job.md"), files.read(id, "analysis.md")]);
  if (jobSource === null) throw new Error("This application has no saved posting and analysis. Start a new one.");
  const savedJob = validateMarkdownFile(jobSchema, "job.md", jobSource);
  if (!savedJob.ok) throw invalid("job.md", savedJob.error.problems);
  const posting = savedJob.body;

  let job: Job;
  let analysis;
  if (analysisSource === null || redo?.step === "analysis") {
    // job.md was written before the model ran, with the posting's link and text (F50).
    if (!hasPostingText(posting)) throw new Error("This application has no posting text yet. Paste the posting's text first.");
    if (savedJob.data.url === undefined) throw invalid("job.md", ["url: is required"]);
    const analysed = await analyse(posting, savedJob.data.url, jobDetails(savedJob.data));

    step("save", "running");
    await beforeWrite();
    // The link, its platform and when the text arrived were written with the text; the
    // analysis adds the details the model copied and the posting's language (Art. IV.7).
    const found = Object.fromEntries(
      Object.entries(analysed.job).filter(([field]) => field !== "url" && field !== "source" && field !== "fetched_at"),
    );
    await files.replace(id, "job.md", patchFrontmatter(jobSource, found));
    await files.add(id, "analysis.md", stringifyFrontmatter(analysed.analysis));
    step("save", "done");
    job = { ...savedJob.data, ...found };
    analysis = analysed.analysis;
  } else {
    const savedAnalysis = validateMarkdownFile(analysisSchema, "analysis.md", analysisSource);
    if (!savedAnalysis.ok) throw invalid("analysis.md", savedAnalysis.error.problems);
    job = savedJob.data;
    analysis = savedAnalysis.data;
    step("analyse", "done");
    step("save", "done");
  }
  send({ type: "saved", id, job: jobSummary(job) });
  // "Redo" of the analysis: the resume and its verification stay as they are (F79).
  if (redo?.step === "analysis" && !redo.after) {
    send({ type: "done", id });
    return id;
  }

  let resume;
  const resumeSource = await files.read(id, "resume.md");
  if (resumeSource === null || redo?.step === "resume") {
    stopIfCancelled(signal);
    step("tailor", "running");
    // Without a usable template the run stops here; the analysis stays saved (Art. VII.4).
    const template = await input.loadTemplate(input.template);
    if (!template.ok) throw new Error(`${template.error.file} isn't ready: ${template.error.problems.join("; ")}`);
    resume = await tailorResume({
      llm,
      profile,
      // The job's details go with its text, as in the analysis (F46).
      posting: postingWithDetails(jobDetails(job), posting),
      analysis,
      template: template.template,
      now,
      onProgress: progress("tailor"),
      onWarning: warning("tailor"),
      signal,
    });
    await beforeWrite();
    await files.add(id, "resume.md", stringifyFrontmatter(resume));
  } else {
    const saved = validateMarkdownFile(resumeFileSchema, "resume.md", resumeSource);
    if (!saved.ok) throw invalid("resume.md", saved.error.problems);
    resume = saved.data;
  }
  step("tailor", "done");

  // "Redo" of the resume: only the code checks, which run every time resume.md is saved; the
  // model review waits for "Verify again", so the resume stays a draft (Art. II.5, F79).
  if (redo?.step === "resume" && !redo.after) {
    await checkOnly({ llm, profile, files, id, now, send, signal }, resume, null, "check");
    send({ type: "done", id });
    return id;
  }

  // Verified, and fixed once when that finds failures (F68). A run that stopped after
  // verification.md was first written has nothing left: the Verification card's button goes on.
  if ((await files.read(id, "verification.md")) === null) {
    await verifyAndFix({ llm, profile, files, id, now, send, signal }, resume, null);
  } else {
    step("check", "done");
    step("review", "done");
  }

  send({ type: "done", id });
  return id;
}
