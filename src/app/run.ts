import type { ListedLink } from "@/domain/posting/links";
import { readNewRunStart, type PastedStart } from "@/domain/posting/start";
import type { RunKind } from "@/domain/run/queue";
import type { RunRequest } from "@/use-cases/runs/registry";
import { runOperations } from "@/composition/runs";
import { answer, selectedProfile } from "@/app/http";

// The routes' side of the runs (Art. V.3): each reads the selected profile from its cookie and
// the request's body, calls the use case, and answers 202 with what it queued, or the problem
// as 400, 404 or 409 (src/use-cases/runs/operations.ts says when).

type Body = { posting?: unknown; url?: unknown } | null;

/** Queues a run for the selected profile; `{ runId }` with 202 (F42). */
export async function enqueueRun(kind: RunKind, input: RunRequest): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.enqueueRun(selected.slug, kind, input), 202);
}

/** The posting's text, pasted with its link, for a run whose fetch failed (F48). */
export async function pasteRun(runId: string, body: Body): Promise<Response> {
  return withPasted(body, (slug, start) => runOperations.pasteRun(slug, runId, start));
}

/** The posting's text, pasted with its link, for an application whose text never arrived (F26). */
export async function pasteApplication(id: string, body: Body): Promise<Response> {
  return withPasted(body, (slug, start) => runOperations.pasteApplication(slug, id, start));
}

/** The home page's box: a posting's text with its link, one application per link (F55). */
export async function enqueuePasted(start: PastedStart): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.enqueuePasted(selected.slug, start), 202);
}

/** One run per link of a list, except the links the profile already has (F33, F47). */
export async function enqueueLinks(links: readonly ListedLink[]): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.enqueueLinks(selected.slug, links), 202);
}

/** "Try again" on an application's page (F19, F50). */
export async function retryApplication(id: string): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.retryApplication(selected.slug, id), 202);
}

/** "Try again" for a run that ended before its analysis was saved (F19). */
export async function retryRun(runId: string): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.retryRun(selected.slug, runId), 202);
}

/** Reads pasted text with its link, 400 without either (F47), and hands it to `paste`. */
async function withPasted(body: Body, paste: (slug: string, start: PastedStart) => ReturnType<typeof runOperations.pasteRun>): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  const read = readNewRunStart(body);
  if ("error" in read) return Response.json({ error: read.error }, { status: 400 });
  return answer(await paste(selected.slug, read.start), 202);
}
