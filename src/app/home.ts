import { APPLICATION_FILES } from "@/domain/job-application/folder";
import { summarizeApplication, type ApplicationSources } from "@/domain/job-application/summary";
import { resumeList, type ResumeCard } from "@/domain/job-application/resume-list";
import { profileRepository } from "@/composition/profiles";
import { runRegistry } from "@/app/run";
import type { RunSummary } from "@/use-cases/runs/registry";

// The sidebar's list of resumes (F55), read for the selected profile only (Art. III.7): its
// applications' files through ProfileRepository, and its runs in memory. `GET /api/runs` answers it
// every time the list refreshes, and a resume's page reads its own card from it first.

/** What the list shows: the profile's runs, which the notifications follow (F38), and its cards. */
export interface Home {
  runs: RunSummary[];
  list: ResumeCard[];
}

/** The profile's runs and list of resumes. Archived runs aren't listed while archiving is disabled (F56). */
export async function readHome(slug: string): Promise<Home> {
  const store = profileRepository();
  const ids = await store.listApplications(slug);
  const summaries = await Promise.all(
    ids.map(async (id) => {
      const files: ApplicationSources = {};
      await Promise.all(APPLICATION_FILES.map(async (file) => (files[file] = await store.readApplicationFile(slug, id, file))));
      return summarizeApplication(id, files);
    }),
  );
  const runs = runRegistry().list(slug);
  return { runs, list: resumeList(summaries.filter((summary) => summary !== null), runs) };
}
