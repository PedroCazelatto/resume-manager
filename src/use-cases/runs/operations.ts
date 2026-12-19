import { restoredJob } from "@/domain/job-application/archive";
import { APPLICATION_FILES, generationFinished, isApplicationId } from "@/domain/job-application/folder";
import { hasPostingText } from "@/domain/job-application/job-file";
import { jobSchema } from "@/domain/job-application/schemas";
import { summarizeApplication, type ApplicationSources } from "@/domain/job-application/summary";
import { savedLinks, skipKnownLinks, type SkippedLine } from "@/domain/posting/known-links";
import type { ListedLink } from "@/domain/posting/links";
import { isIndeedLink } from "@/domain/posting/sites";
import { readNewRunStart, type PastedStart } from "@/domain/posting/start";
import type { RunKind } from "@/domain/run/queue";
import { readRedo, redoKind, redoRefusal } from "@/domain/run/redo";
import { validateMarkdownFile, type FileError } from "@/domain/shared/markdown/validate";
import { verificationSchema } from "@/domain/verification/schema";
import type { ProfileRepository } from "@/ports/profile-repository";
import { fail, ok, type Outcome } from "@/use-cases/outcome";
import type { ApplicationFolders } from "@/use-cases/runs/folders";
import type { RunRegistry, RunRequest } from "@/use-cases/runs/registry";

// What the user starts on a profile's runs (F09, F10, F19, F26, F33, F47, F48, F50, F55): queue
// links or pasted text, paste the text a run or an application needs, try a run again. Each
// operation works on the profile it is given only (Art. III.7) and answers a plain outcome.

export interface RunOperationsDeps {
  profiles: () => ProfileRepository;
  registry: () => RunRegistry;
  folders: ApplicationFolders;
}

/** A run that was queued. */
export type Queued = { runId: string };

/** A request's body with pasted text and its link, as it arrived: read only once the profile is valid. */
export type PastedBody = Parameters<typeof readNewRunStart>[0];

/** What queueing a list of links did. */
export type QueuedLinks = { runIds: string[]; skipped: SkippedLine[]; problems: FileError[] };

export function createRunOperations({ profiles, registry, folders }: RunOperationsDeps) {
  const unknownRun = () => fail("unknown", "Unknown run.");
  const unknownApplication = () => fail("unknown", "Unknown application.");
  const refused = (error: string) => fail("conflict", error);

  /** A profile whose files load: generation is blocked until it is valid. */
  async function ready(slug: string): Promise<Outcome> {
    const loaded = await profiles().loadProfile(slug);
    return loaded.ok ? ok() : fail("invalid", "Fix the profile's problems first.");
  }

  /**
   * Queues a run and answers its ID right away; its progress arrives through the run's event
   * stream (F42). Pasted text gets its application's folder and job.md first, with the text, so
   * it survives a restart (F50).
   */
  async function enqueueRun(slug: string, kind: RunKind, input: RunRequest): Promise<Outcome<Queued>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    const { start } = input;
    const request =
      "posting" in start && input.applicationId === undefined
        ? { ...input, applicationId: await folders.create(slug, start.url, start.posting) }
        : input;
    return ok({ runId: registry().enqueue(slug, kind, request) });
  }

  /** The profile's validity first, then the pasted text with its link: invalid without either (F47). */
  async function readPasted(slug: string, body: PastedBody): Promise<Outcome<PastedStart>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    const read = readNewRunStart(body);
    return "error" in read ? fail("invalid", read.error) : ok(read.start);
  }

  /**
   * The posting's text, pasted with its link, for a run whose fetch failed or that is an Indeed
   * link's run: the text becomes the body of its application's job.md, every other field kept
   * (F50), and the same run joins the end of the run queue (F48). Invalid without the text or its
   * link; unknown for another profile's run; a conflict for a run that doesn't need its text, or
   * whose job.md is missing or not valid (named with its path and problems, Art. IV.6).
   */
  async function pasteRun(slug: string, runId: string, body: PastedBody): Promise<Outcome<Queued>> {
    const read = await readPasted(slug, body);
    if (!read.ok) return read;
    const start = read.value;
    const runs = registry();
    const target = runs.pasteTarget(slug, runId);
    if (target === "unknown") return unknownRun();
    if (target === "refused") return refused("This run doesn't need the posting's text.");
    // A run whose folder couldn't be made when its fetch started gets it now, with the text.
    let applicationId = target.applicationId;
    if (applicationId === undefined) applicationId = await folders.create(slug, start.url, start.posting);
    else {
      const problem = await folders.pasted(slug, applicationId, start.posting);
      if (problem !== null) return refused(problem);
    }

    const result = runs.paste(slug, runId, start, applicationId);
    if (result === "unknown") return unknownRun();
    if (result === "refused") return refused("This run doesn't need the posting's text.");
    return ok({ runId });
  }

  /**
   * The posting's text, pasted with its link, for an application whose text never arrived and
   * that has no run in memory to take it, as after a restart (F26): the text becomes the body of
   * its job.md, every other field kept, its link included (F50), and the application starts
   * again from its analysis, as "Try again" does. Invalid without the text or its link; unknown
   * application; a conflict when it has its text already, is archived, has a run fetching,
   * waiting or running, or its job.md isn't valid (named with its path and problems, Art. IV.6).
   */
  async function pasteApplication(slug: string, id: string, body: PastedBody): Promise<Outcome<Queued>> {
    const read = await readPasted(slug, body);
    if (!read.ok) return read;
    return pasteInto(slug, id, read.value.posting, "This application doesn't need the posting's text.");
  }

  /** Writes pasted text into an application whose text never arrived, and starts it again (F26). `hasText` is the refusal when it has its text. */
  async function pasteInto(slug: string, id: string, posting: string, hasText: string): Promise<Outcome<Queued>> {
    if (!isApplicationId(id)) return unknownApplication();
    const file = `applications/${id}/job.md`;
    const source = await profiles().readApplicationFile(slug, id, "job.md");
    if (source === null) return unknownApplication();
    const job = validateMarkdownFile(jobSchema, file, source);
    if (!job.ok) return refused(`${job.error.file} has problems: ${job.error.problems.join("; ")}`);
    if (registry().busy(slug, { applicationId: id })) return refused("This application has a run waiting or running.");
    if (job.data.archived_at !== undefined) return refused("This application is archived. Restore it first.");
    if (hasPostingText(job.body)) return refused(hasText);

    const problem = await folders.pasted(slug, id, posting);
    if (problem !== null) return refused(problem);
    const started = await startAgain(slug, id, false);
    if ("error" in started) return refused(`${started.error.file} has problems: ${started.error.problems.join("; ")}`);
    return ok(started);
  }

  /**
   * The home page's box: a posting's text with its link, for a link that can't be fetched (F55).
   * One application per link (decision 14): a link whose application failed or was cancelled and
   * has no text yet gets the text, and starts again; one whose application already has its text
   * is refused, to be tried again from its page; a link that is in the list, or whose application
   * is waiting, running or finished, is refused with why. Any other link makes a new application,
   * as pasted text does (F09).
   */
  async function enqueuePasted(slug: string, start: PastedStart): Promise<Outcome<Queued>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    const { saved } = await readSavedLinks(slug);
    const kept = skipKnownLinks([{ line: 1, text: start.url, url: start.url }], registry().list(slug), saved);
    const [skipped] = kept.skipped;
    if (skipped) return refused(`Nothing was added: ${skipped.reason.replace(/^Skipped: i/, "i")}`);
    const [link] = kept.links;
    if (link?.applicationId === undefined) return enqueueRun(slug, "new", { start });
    return pasteInto(slug, link.applicationId, start.posting, "This application already has its posting's text. Open it and press “Try again”.");
  }

  /**
   * Queues one run per link of a list, in the order given (F33), except the links the profile
   * already has, which are skipped (F47). A link whose application failed or was cancelled starts
   * that same application again instead, archived or not (F50). Answers the `runIds` queued, the
   * `skipped` lines with why, and the `problems` of the saved `job.md` files that couldn't be
   * checked. Every link being skipped is not an error.
   */
  async function enqueueLinks(slug: string, links: readonly ListedLink[]): Promise<Outcome<QueuedLinks>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    const runs = registry();
    const { saved, problems } = await readSavedLinks(slug);
    const kept = skipKnownLinks(links, runs.list(slug), saved);
    const runIds: string[] = [];
    for (const { url, applicationId } of kept.links) {
      if (applicationId !== undefined) {
        const started = await startAgain(slug, applicationId, true);
        if ("error" in started) problems.push(started.error);
        else runIds.push(started.runId);
        continue;
      }
      // An Indeed link is never fetched, so its application is made now, as it is added (F50).
      const indeed = isIndeedLink(url) ? await folders.create(slug, url) : undefined;
      runIds.push(runs.enqueue(slug, "new", { start: { url }, ...(indeed === undefined ? {} : { applicationId: indeed }) }));
    }
    return ok({ runIds, skipped: kept.skipped, problems });
  }

  /** The links of the profile's saved applications, from their `job.md` files, and whether each one's generation finished (Art. III.7, F50). */
  async function readSavedLinks(slug: string): Promise<ReturnType<typeof savedLinks>> {
    const store = profiles();
    const ids = await store.listApplications(slug);
    const files = await Promise.all(
      ids.map(async (id) => {
        const read = await Promise.all(APPLICATION_FILES.map(async (file) => ({ file, source: await store.readApplicationFile(slug, id, file) })));
        const present = read.filter(({ source }) => source !== null).map(({ file }) => file);
        return { id, source: read.find(({ file }) => file === "job.md")?.source ?? null, finished: generationFinished(present) };
      }),
    );
    return savedLinks(files.flatMap(({ id, source, finished }) => (source === null ? [] : [{ id, source, finished }])));
  }

  /**
   * Starts an application of the profile again, as "Try again" does (F19, F50). While its job.md
   * has no posting text, its link is fetched again into it; an Indeed link is listed as needing
   * its text instead, never requested (F47). Otherwise the run continues it from its first step
   * without saved output. `unarchive` takes it out of the archived list first: `archived_at`
   * leaves its job.md and its runs come back to the list (F48). Answers the new run's ID, or a
   * job.md that is missing or not valid, which is left as it is (Art. IV.6).
   */
  async function startAgain(slug: string, id: string, unarchive: boolean): Promise<Queued | { error: FileError }> {
    const store = profiles();
    const file = `applications/${id}/job.md`;
    const source = await store.readApplicationFile(slug, id, "job.md");
    if (source === null) return { error: { file, problems: ["the file doesn't exist"] } };
    const job = validateMarkdownFile(jobSchema, file, source);
    if (!job.ok) return { error: job.error };

    const runs = registry();
    if (unarchive && job.data.archived_at !== undefined) {
      const restored = restoredJob(source, file);
      if (restored.ok) await store.replaceApplicationFile(slug, id, "job.md", restored.source);
      runs.restore(slug, { applicationId: id });
    }
    const { url } = job.data;
    const start = hasPostingText(job.body) || url === undefined ? { id } : { url };
    return { runId: runs.enqueue(slug, "retry", { start, applicationId: id }) };
  }

  /**
   * "Try again" on an application's page (F19): starts it again as `startAgain` does, so an
   * application whose posting's text never arrived has its link fetched again (F50). It stays
   * archived if it was (F48). A job.md that is missing or not valid is left for the run to report.
   */
  async function retryApplication(slug: string, id: string): Promise<Outcome<Queued>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    const started = await startAgain(slug, id, false);
    return ok("error" in started ? { runId: registry().enqueue(slug, "retry", { start: { id } }) } : started);
  }

  /**
   * "Regenerate" on a done resume (F64): queues a run that writes the resume and its verification
   * again from the current profile, keeping the analysis, and archives the earlier ones just before
   * it writes (Art. VI, F79). Unknown application; a conflict while its resume isn't done, one of
   * its files has problems, or a run of it is waiting or running.
   */
  async function regenerateApplication(slug: string, id: string): Promise<Outcome<Queued>> {
    const read = await redoable(slug, id);
    if (!read.ok) return read;
    if (!read.value.summary.finished) return refused("This resume isn't done yet.");
    return ok({ runId: registry().enqueue(slug, "regenerate", { start: { id }, applicationId: id }) });
  }

  /**
   * "Redo" or "Restart from here" on a step of a resume (F79), named by the request's body as
   * `{ step, after }`: queues the run that redoes it, which archives the files it replaces just
   * before it writes its own. Invalid body; unknown application; a conflict while one of its
   * files has problems, a run of it waits or works, or the step can't be redone on its files.
   */
  async function redoApplication(slug: string, id: string, body: unknown): Promise<Outcome<Queued>> {
    const redo = readRedo(body);
    if (redo === null) return fail("invalid", "Name the step to redo.");
    const read = await redoable(slug, id);
    if (!read.ok) return read;
    const { files } = read.value;
    const verification = files["verification.md"];
    const parsed = typeof verification === "string" ? validateMarkdownFile(verificationSchema, "verification.md", verification) : null;
    const refusal = redoRefusal(redo, {
      analysis: typeof files["analysis.md"] === "string",
      resume: typeof files["resume.md"] === "string",
      openFailures: parsed?.ok ? parsed.data.failures.filter((failure) => !failure.dismissed).length : 0,
    });
    if (refusal !== null) return refused(refusal);
    return ok({ runId: registry().enqueue(slug, redoKind(redo), { start: { id }, applicationId: id }) });
  }

  /**
   * An application of a valid profile that "Regenerate" or a redo may start on: known, its files
   * without problems (Art. IV.6), and no run of it waiting or working.
   */
  async function redoable(slug: string, id: string): Promise<Outcome<{ files: ApplicationSources; summary: NonNullable<ReturnType<typeof summarizeApplication>> }>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    if (!isApplicationId(id)) return unknownApplication();
    const store = profiles();
    const files: ApplicationSources = {};
    await Promise.all(APPLICATION_FILES.map(async (file) => (files[file] = await store.readApplicationFile(slug, id, file))));
    const summary = summarizeApplication(id, files);
    if (summary === null || files["job.md"] === null) return unknownApplication();
    if (summary.problems.length > 0) return refused("Fix this application's files first.");
    if (registry().busy(slug, { applicationId: id })) return refused("This application has a run waiting or running.");
    return ok({ files, summary });
  }

  /**
   * The Verification card's button (F68): "Fix and verify again" while verification.md has open
   * failures, otherwise "Verify again". Both run the same steps (`verifyAndFix`); the kind names
   * the run as its button does. Unknown application.
   */
  async function verifyAgain(slug: string, id: string): Promise<Outcome<Queued>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    if (!isApplicationId(id)) return unknownApplication();
    const source = await profiles().readApplicationFile(slug, id, "verification.md");
    const verification = source === null ? null : validateMarkdownFile(verificationSchema, "verification.md", source);
    const open = verification?.ok === true && verification.data.failures.some((failure) => !failure.dismissed);
    return ok({ runId: registry().enqueue(slug, open ? "fix" : "verify", { start: { id } }) });
  }

  /** "Try again" for a run that ended before its analysis was saved: queues a new run with the posting the server kept with it (F19). */
  async function retryRun(slug: string, runId: string): Promise<Outcome<Queued>> {
    const valid = await ready(slug);
    if (!valid.ok) return valid;
    const result = registry().retry(slug, runId);
    if (result === "unknown") return unknownRun();
    if (result === "refused") return refused("This run can't be tried again from here.");
    return ok(result);
  }

  return {
    enqueueRun,
    pasteRun,
    pasteApplication,
    enqueuePasted,
    enqueueLinks,
    retryApplication,
    regenerateApplication,
    redoApplication,
    verifyAgain,
    retryRun,
  };
}

export type RunOperations = ReturnType<typeof createRunOperations>;
