import { applicationFolderName } from "@/domain/job-application/folder";
import { planUpdate, shownUpdate, type ShownUpdate, type UpdatePlan } from "@/domain/job-application/update";
import type { ProfileRepository } from "@/ports/profile-repository";
import type { RunRegistry } from "@/use-cases/runs/registry";

// The one-time update of the applications saved before F50 (Art. IV.8). The page shows what it
// will do; nothing changes until the user confirms. Everything goes through ProfileRepository, in
// the given profile only (Art. III.7): job.md is replaced atomically, and a folder is renamed in
// one `rename` (Art. IV.8). The new UUIDs come from the composition. Its card is disabled in the
// UI since F56; the code is kept.

/** Whether a request names the same folders as the update would touch now. */
function sameUpdate(shown: ShownUpdate, now: ShownUpdate): boolean {
  const same = (a: readonly string[], b: readonly string[]) => {
    const sortedB = b.toSorted();
    return a.length === b.length && a.toSorted().every((id, i) => id === sortedB[i]);
  };
  return same(shown.rewrite, now.rewrite) && same(shown.rename, now.rename) && same(shown.delete, now.delete);
}

export interface UpdateDeps {
  profiles: () => ProfileRepository;
  registry: () => RunRegistry;
  newId: () => string;
}

export function createUpdateOperations({ profiles, registry, newId }: UpdateDeps) {
  /** What the update will do to the profile's applications. */
  async function readUpdate(slug: string): Promise<UpdatePlan> {
    const store = profiles();
    const ids = await store.listApplications(slug);
    return planUpdate(await Promise.all(ids.map(async (id) => ({ id, job: await store.readApplicationFile(slug, id, "job.md") }))));
  }

  /**
   * Updates the profile's old applications once the user confirmed what the page showed
   * (Art. IV.8, F50): the ones without a link are deleted, folder and all; each old job.md is
   * rewritten to the new fields; each old folder is renamed to a new random UUID, with everything
   * inside it. The runs in memory follow the new names. Refused, with nothing changed, when the
   * applications changed since they were shown, or when one of them has a run fetching, waiting
   * or running. An application whose job.md is missing or not valid is left as it is.
   */
  async function applyUpdate(slug: string, shown: ShownUpdate): Promise<{ ok: true } | { ok: false; problems: string[] }> {
    const plan = await readUpdate(slug);
    if (!sameUpdate(shown, shownUpdate(plan))) {
      return { ok: false, problems: ["The applications changed since the update was shown. Look at it again, then confirm."] };
    }
    const runs = registry();
    const touched = new Set([...plan.delete, ...plan.rewrite.map(({ id }) => id), ...plan.rename]);
    if ([...touched].some((id) => runs.busy(slug, { applicationId: id }))) {
      return { ok: false, problems: ["An application to update has a run waiting or running. Confirm the update once it has ended."] };
    }

    const store = profiles();
    for (const id of plan.delete) {
      await store.deleteApplication(slug, id);
      runs.forget(slug, id);
    }
    for (const { id, job } of plan.rewrite) await store.replaceApplicationFile(slug, id, "job.md", job);
    for (const id of plan.rename) {
      const to = applicationFolderName(newId());
      await store.renameApplication(slug, id, to);
      runs.renamed(slug, id, to);
    }
    return { ok: true };
  }

  return { readUpdate, applyUpdate };
}

export type UpdateOperations = ReturnType<typeof createUpdateOperations>;
