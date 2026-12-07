import { readSelectedProfile } from "@/app/profiles";
import { profileRepository } from "@/composition/profiles";
import { readHome } from "@/composition/runs";
import { isApplicationId } from "@/domain/job-application/folder";
import { jobHeading } from "@/domain/job-application/job";
import { jobSchema } from "@/domain/job-application/schemas";
import { validateMarkdownFile } from "@/domain/shared/markdown/validate";

// Each page's tab title, before " · Resume Manager" (decision 42). A page whose title can't be
// read keeps the app's name alone. Only the selected profile is read (Art. III.7).

/** The title of an application's page and of its PDF: its job's heading, as the page's <h1>. */
export async function applicationTitle(id: string): Promise<string | undefined> {
  if (!isApplicationId(id)) return undefined;
  const store = profileRepository();
  const slug = await readSelectedProfile((await store.listProfiles()).slugs);
  if (!slug) return undefined;
  const source = await store.readApplicationFile(slug, id, "job.md");
  if (source === null) return undefined;
  const job = validateMarkdownFile(jobSchema, "job.md", source);
  return job.ok ? jobHeading(job.data, id) : undefined;
}

/** The title of a link's page while it has no application: the run's title or link, as the page's <h1>. */
export async function runTitle(runId: string): Promise<string | undefined> {
  const slug = await readSelectedProfile((await profileRepository().listProfiles()).slugs);
  if (!slug) return undefined;
  const run = (await readHome(slug)).runs.find((r) => r.runId === runId);
  return run ? (run.title ?? run.url ?? runId) : undefined;
}
