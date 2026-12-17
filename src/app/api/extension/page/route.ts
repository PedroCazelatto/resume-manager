import { refuseUnlessExtension } from "@/app/extension";
import { answer, selectedProfile } from "@/app/http";
import { actOnPage } from "@/composition/extension";
import { readPageRead } from "@/domain/page/schemas";
import { LlmError } from "@/ports/llm-client";

/**
 * "Use this page" in the extension's side panel (F45): the page the user is on, as the extension
 * read it. The model says what it is; a posting without a form starts a resume for the selected
 * profile. Answers `{ kind, runId? , error?, warning? }`, or the model's error with 502.
 */
export async function POST(request: Request): Promise<Response> {
  const refused = refuseUnlessExtension(request);
  if (refused) return refused;
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  const read = readPageRead(await request.json().catch(() => null));
  if ("error" in read) return Response.json({ error: read.error }, { status: 400 });
  try {
    return answer(await actOnPage(selected.slug, read.page));
  } catch (error) {
    // The model's messages never hold the page or the profile (Art. III.4).
    if (error instanceof LlmError) return Response.json({ error: error.message }, { status: 502 });
    throw error;
  }
}
