import { APPLICATION_FILES } from "@/domain/job-application/folder";
import { resumeList, type ResumeCard } from "@/domain/job-application/resume-list";
import { summarizeApplication, type ApplicationSources } from "@/domain/job-application/summary";
import type { ProfileRepository } from "@/ports/profile-repository";
import type { RunRegistry, RunSummary, SkillRunSummary } from "@/use-cases/runs/registry";

// The sidebar's list of resumes (F55), read for the given profile only (Art. III.7): its
// applications' files through ProfileRepository, and its runs in memory. The open pages get it
// over their WebSocket each time it changes (F53), `GET /api/runs` answers it once, and a resume's
// page reads its own card from it first.

/**
 * What the list shows: the profile's runs, which the notifications follow (F38), and its cards;
 * with the runs writing approved skills into the profile, which the home page shows (F63).
 */
export interface Home {
  runs: RunSummary[];
  list: ResumeCard[];
  skills: SkillRunSummary[];
}

export interface ResumeListDeps {
  profiles: () => ProfileRepository;
  registry: () => RunRegistry;
}

/** Reads a profile's runs and list of resumes. Archived runs aren't listed while archiving is disabled (F56). */
export function createReadHome({ profiles, registry }: ResumeListDeps): (slug: string) => Promise<Home> {
  return async (slug) => {
    const store = profiles();
    const ids = await store.listApplications(slug);
    const summaries = await Promise.all(
      ids.map(async (id) => {
        const files: ApplicationSources = {};
        await Promise.all(APPLICATION_FILES.map(async (file) => (files[file] = await store.readApplicationFile(slug, id, file))));
        return summarizeApplication(id, files);
      }),
    );
    const runs = registry().list(slug);
    return { runs, list: resumeList(summaries.filter((summary) => summary !== null), runs), skills: registry().skillRuns(slug) };
  };
}
