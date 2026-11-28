import { applicationFolderName } from "@/domain/job-application/folder";
import { fetchedJobFile, newJobFile, pastedJobFile, type JobFileChange } from "@/domain/job-application/job-file";
import type { ProfileRepository } from "@/ports/profile-repository";
import type { RunFolders } from "@/use-cases/runs/registry";

// An application's folder and job.md are made and written before its run reaches the model
// (F50): when its link's fetch starts, when an Indeed link or pasted text is added, and when the
// posting's text is pasted. Everything goes through ProfileRepository, in the run's profile only
// (Art. III.7), and every write is atomic (Art. IV.8). The UUID and the clock come from the
// composition (Art. V.3).

export interface ApplicationFolders extends RunFolders {
  /**
   * Makes a new application's folder and job.md for a link, with the posting's text when it is
   * already known (pasted); returns the application's ID.
   */
  create(profile: string, url: string, text?: string): Promise<string>;
  /**
   * Writes pasted text into an application's job.md. Answers the problem that kept it from being
   * written, an invalid or missing job.md named with its path (Art. IV.6), or null once written.
   */
  pasted(profile: string, id: string, text: string): Promise<string | null>;
}

/**
 * `store` gives the profile repository each time, so a test can point it at a scratch copy of the
 * profiles. The clock and the new IDs come from the composition (Art. V.3).
 */
export function createApplicationFolders(store: () => ProfileRepository, now: () => Date, newId: () => string): ApplicationFolders {
  /** Rewrites job.md, unless it is missing or not valid: then it is left as it is and named. */
  async function changeJob(profile: string, id: string, change: (source: string, file: string) => JobFileChange) {
    const file = `applications/${id}/job.md`;
    const source = await store().readApplicationFile(profile, id, "job.md");
    if (source === null) return `${file} doesn't exist.`;
    const changed = change(source, file);
    if (!changed.ok) return `${changed.error.file} has problems: ${changed.error.problems.join("; ")}`;
    await store().replaceApplicationFile(profile, id, "job.md", changed.source);
    return null;
  }

  return {
    async create(profile, url, text) {
      const id = applicationFolderName(newId());
      const job = newJobFile(url, text === undefined ? undefined : { posting: text, at: now().toISOString() });
      await store().createApplication(profile, id, { "job.md": job });
      return id;
    },
    fetched: (profile, id, posting) => changeJob(profile, id, (source, file) => fetchedJobFile(source, file, posting, now().toISOString())),
    pasted: (profile, id, text) => changeJob(profile, id, (source, file) => pastedJobFile(source, file, text, now().toISOString())),
    async remove(profile, id) {
      await store().deleteApplication(profile, id);
    },
  };
}
