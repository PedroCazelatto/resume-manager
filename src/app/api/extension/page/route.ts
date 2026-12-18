import { refuseUnlessExtension } from "@/app/extension";
import { selectedProfile } from "@/app/http";
import { actOnPage } from "@/composition/extension";
import { readPageRead } from "@/domain/page/schemas";
import { LlmError } from "@/ports/llm-client";

/**
 * "Use this page" in the extension's side panel (F45, F77): the page the user is on, as the
 * extension read it. Streams one JSON message per line: `{ type: "kind", kind }` as soon as the
 * model says what the page is, so the side panel can show "Filling the form…", then
 * `{ type: "answer", … }` with what was done (a resume started, or the form's answers), or
 * `{ type: "error", error }`.
 */
export async function POST(request: Request): Promise<Response> {
  const refused = refuseUnlessExtension(request);
  if (refused) return refused;
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;
  const read = readPageRead(await request.json().catch(() => null));
  if ("error" in read) return Response.json({ error: read.error }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (message: object) => controller.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
      try {
        const outcome = await actOnPage(selected.slug, read.page, (kind) => send({ type: "kind", kind }));
        send(outcome.ok ? { type: "answer", ...outcome.value } : { type: "error", error: outcome.error });
      } catch (error) {
        // The model's messages never hold the page or the profile (Art. III.4).
        if (error instanceof LlmError) {
          send({ type: "error", error: error.message });
        } else {
          console.error(error);
          send({ type: "error", error: "Something went wrong. See the server console." });
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
