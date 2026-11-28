import { archivedJob, deletable, restoredJob, type JobChange } from "@/domain/job-application/archive";
import { APPLICATION_FILES, isApplicationId } from "@/domain/job-application/folder";
import type { ArchiveTarget } from "@/domain/run/queue";
import type { ProfileRepository } from "@/ports/profile-repository";
import { fail, ok, type Outcome } from "@/use-cases/outcome";
import type { RunRegistry } from "@/use-cases/runs/registry";

// Archiving and restoring a run or an application (F48). An application keeps its archived state
// as `archived_at` in its job.md, written through ProfileRepository, atomically, for the profile
// given only (Art. III.7, IV.7, IV.8); a run without an application keeps it in memory. Nothing is
// deleted, so no confirmation is asked. Deleting is only for an archived application that never
// finished, once the user confirmed it (F26). Disabled in the UI since F56; the code is kept.

export interface ArchiveDeps {
  profiles: () => ProfileRepository;
  registry: () => RunRegistry;
  now: () => Date;
}

export function createArchiveOperations({ profiles, registry, now }: ArchiveDeps) {
  const unknownRun = () => fail("unknown", "Unknown run.");
  const unknownApplication = () => fail("unknown", "Unknown application.");
  const refused = (error: string) => fail("conflict", error);

  /**
   * Rewrites an application's job.md with `change`. "unchanged" when it was already as asked
   * (archived, or not archived); a problem when the application is unknown or its job.md isn't
   * valid, which is named with its path and problems and left as it is (Art. IV.6).
   */
  async function changeJob(
    slug: string,
    id: string,
    change: (source: string, file: string) => JobChange,
  ): Promise<"changed" | "unchanged" | Outcome> {
    if (!isApplicationId(id)) return unknownApplication();
    const store = profiles();
    const source = await store.readApplicationFile(slug, id, "job.md");
    if (source === null) return unknownApplication();
    const changed = change(source, `applications/${id}/job.md`);
    if (!changed.ok) {
      if (changed.reason !== "invalid") return "unchanged";
      return refused(`${changed.error.file} has problems: ${changed.error.problems.join("; ")}`);
    }
    await store.replaceApplicationFile(slug, id, "job.md", changed.source);
    return "changed";
  }

  /** Writes the target's application, if it has one; the problem when that didn't work. */
  async function writeTarget(slug: string, target: ArchiveTarget, change: (source: string, file: string) => JobChange): Promise<Outcome | null> {
    if (!("applicationId" in target)) return null;
    const result = await changeJob(slug, target.applicationId, change);
    return typeof result === "string" ? null : result;
  }

  /**
   * The archive button of a run: its application gets `archived_at` and every run of it leaves
   * the list, or the run alone does, in memory, while it has no application. Unknown for another
   * profile's run; a conflict for a run that hasn't ended, is archived already, or whose
   * application still has a run waiting or running, and for an application whose job.md isn't valid.
   */
  async function archiveRun(slug: string, runId: string): Promise<Outcome> {
    const runs = registry();
    const target = runs.archiveTarget(slug, runId);
    if (target === "unknown") return unknownRun();
    if (target === "refused") return refused("Only a run that ended can be archived, and not while a run of its application is waiting or running.");

    const at = now().toISOString();
    // An application archived from elsewhere keeps its time; its runs still leave the list.
    const failed = await writeTarget(slug, target, (source, file) => archivedJob(source, file, at));
    if (failed) return failed;
    runs.archive(slug, target, at);
    return ok();
  }

  /**
   * Restores an archived run: its application loses `archived_at`, and the run comes back to the
   * list, as cancelled when it hadn't finished. Unknown for another profile's run; a conflict for
   * one that isn't archived, or whose job.md isn't valid.
   */
  async function restoreRun(slug: string, runId: string): Promise<Outcome> {
    const runs = registry();
    const target = runs.restoreTarget(slug, runId);
    if (target === "unknown") return unknownRun();
    if (target === "refused") return refused("This run isn't archived.");

    const failed = await writeTarget(slug, target, restoredJob);
    if (failed) return failed;
    runs.restore(slug, target);
    return ok();
  }

  /**
   * Archives an application by its ID, with or without a run in memory: `archived_at` goes into
   * its job.md, and its runs leave the list. Unknown application; a conflict when it is archived
   * already, has a run waiting or running, or its job.md isn't valid.
   */
  async function archiveApplication(slug: string, id: string): Promise<Outcome> {
    const runs = registry();
    const target = { applicationId: id };
    if (runs.busy(slug, target)) return refused("This application has a run waiting or running.");

    const at = now().toISOString();
    const result = await changeJob(slug, id, (source, file) => archivedJob(source, file, at));
    if (typeof result !== "string") return result;
    if (result === "unchanged") return refused("This application is already archived.");
    runs.archive(slug, target, at);
    return ok();
  }

  /**
   * Restores an application by its ID: `archived_at` leaves its job.md, and its runs come back
   * to the list. Unknown application; a conflict when it isn't archived or its job.md isn't valid.
   */
  async function restoreApplication(slug: string, id: string): Promise<Outcome> {
    const result = await changeJob(slug, id, restoredJob);
    if (typeof result !== "string") return result;
    if (result === "unchanged") return refused("This application isn't archived.");
    registry().restore(slug, { applicationId: id });
    return ok();
  }

  /**
   * Deletes an archived application that never finished, once the user confirmed it in the dialog
   * that says it can't be recovered (Art. IV.8, F26): its whole folder goes, job.md, analysis.md,
   * resume.md, verification.md and archive/ included, and its runs leave the list. Only the given
   * profile's applications/ is touched, through ProfileRepository, which refuses anything that
   * isn't an application's name and a symlinked folder (Art. III.7). Unknown application; a
   * conflict when it isn't archived, finished, has a run waiting or running, or its job.md isn't
   * valid (named with its path and problems, Art. IV.6).
   */
  async function deleteApplication(slug: string, id: string): Promise<Outcome> {
    if (!isApplicationId(id)) return unknownApplication();
    const store = profiles();
    const files = await Promise.all(APPLICATION_FILES.map(async (file) => ({ file, source: await store.readApplicationFile(slug, id, file) })));
    const job = files.find(({ file }) => file === "job.md")?.source ?? null;
    if (job === null) return unknownApplication();
    const runs = registry();
    if (runs.busy(slug, { applicationId: id })) return refused("This application has a run waiting or running.");
    const present = files.filter(({ source }) => source !== null).map(({ file }) => file);
    const allowed = deletable(job, `applications/${id}/job.md`, present);
    if (!allowed.ok) {
      if (allowed.reason === "invalid") return refused(`${allowed.error.file} has problems: ${allowed.error.problems.join("; ")}`);
      return refused("Only an archived application that never finished can be deleted.");
    }

    try {
      await store.deleteApplication(slug, id);
    } catch (error) {
      // The error names the folder at most, never its content (Art. III.4).
      console.error(error);
      return refused(`Couldn't delete applications/${id}/. See the server console.`);
    }
    runs.forget(slug, id);
    return ok();
  }

  return { archiveRun, restoreRun, archiveApplication, restoreApplication, deleteApplication };
}

export type ArchiveOperations = ReturnType<typeof createArchiveOperations>;
