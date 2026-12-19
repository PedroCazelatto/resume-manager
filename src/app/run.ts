import type { ListedLink } from "@/domain/posting/links";
import type { PastedStart } from "@/domain/posting/start";
import type { RunKind } from "@/domain/run/queue";
import type { PastedBody } from "@/use-cases/runs/operations";
import type { RunRequest } from "@/use-cases/runs/registry";
import { runOperations } from "@/composition/runs";
import { answer, selectedProfile } from "@/app/http";

// The routes' side of the runs (Art. V.3): each reads the selected profile from its cookie,
// calls the use case with the request's body, and answers 202 with what it queued, or the
// problem as 400, 404 or 409 (src/use-cases/runs/operations.ts says when).

/** Queues a run for the selected profile; `{ runId }` with 202 (F42). */
export async function enqueueRun(kind: RunKind, input: RunRequest): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.enqueueRun(selected.slug, kind, input), 202);
}

/** The posting's text, pasted with its link, for a run whose fetch failed (F48). */
export async function pasteRun(runId: string, body: PastedBody): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.pasteRun(selected.slug, runId, body), 202);
}

/** The posting's text, pasted with its link, for an application whose text never arrived (F26). */
export async function pasteApplication(id: string, body: PastedBody): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.pasteApplication(selected.slug, id, body), 202);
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

/** "Regenerate" on a done resume's page (F64). */
export async function regenerateApplication(id: string): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.regenerateApplication(selected.slug, id), 202);
}

/** "Redo" or "Restart from here" on a step of a resume's page (F79). */
export async function redoApplication(id: string, body: unknown): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.redoApplication(selected.slug, id, body), 202);
}

/** The Verification card's button: "Verify again", or "Fix and verify again" with failures open (F68). */
export async function verifyAgain(id: string): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.verifyAgain(selected.slug, id), 202);
}

/** "Try again" for a run that ended before its analysis was saved (F19). */
export async function retryRun(runId: string): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  return answer(await runOperations.retryRun(selected.slug, runId), 202);
}

