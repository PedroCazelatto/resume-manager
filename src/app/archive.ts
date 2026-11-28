import { archiveOperations } from "@/composition/runs";
import { answer, selectedProfile } from "@/app/http";

// The routes' side of archiving (F48, F26), disabled in the UI since F56: each reads the
// selected profile from its cookie, calls the use case, and answers 204 when it worked, or the
// problem as 404 or 409 (src/use-cases/job-application/archive.ts says when).

async function forSelected(act: (slug: string) => ReturnType<typeof archiveOperations.archiveRun>): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await act(selected.slug), 204);
}

export const archiveRun = (runId: string) => forSelected((slug) => archiveOperations.archiveRun(slug, runId));
export const restoreRun = (runId: string) => forSelected((slug) => archiveOperations.restoreRun(slug, runId));
export const archiveApplication = (id: string) => forSelected((slug) => archiveOperations.archiveApplication(slug, id));
export const restoreApplication = (id: string) => forSelected((slug) => archiveOperations.restoreApplication(slug, id));
export const deleteApplication = (id: string) => forSelected((slug) => archiveOperations.deleteApplication(slug, id));
