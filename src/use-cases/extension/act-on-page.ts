import { z } from "zod";
import { PAGE_KINDS, type PageKind, type PageRead } from "../../domain/page/schemas";
import { readNewRunStart } from "../../domain/posting/start";
import type { LlmClient } from "../../ports/llm-client";
import { ok, type Outcome } from "../outcome";
import { generateWithWarning } from "../pipeline/llm";
import { buildPageKindPrompt, PAGE_KIND_SYSTEM } from "../prompts/page-kind";
import type { Queued } from "../runs/operations";

// "Use this page" in the browser extension's side panel (F45): the model says what kind of page
// the user is on. A posting without a form starts a resume from the page's text and address,
// exactly as "New resume" does (decisions 2, 4 and 14). A form is filled by F77; until then the
// side panel only says what it is.

/** What the side panel shows after "Use this page". */
export type PageAnswer =
  | { kind: "posting"; runId: string; warning?: string }
  | { kind: "posting"; error: string; warning?: string }
  | { kind: "form"; warning?: string }
  | { kind: "other"; warning?: string };

export interface ActOnPageDeps {
  /** The extension's model, whose calls go ahead of the queue's (F45). */
  llm: () => LlmClient;
  /** Starts a resume from a posting's text and link, as "New resume" does. */
  enqueuePasted: (slug: string, start: { posting: string; url: string }) => Promise<Outcome<Queued>>;
}

const pageKindReply = z.object({ kind: z.enum(PAGE_KINDS) });

/** Asks the model what the page is, at a low temperature (Art. V.6). Throws the model's error (LlmError). */
export async function readPageKind(llm: LlmClient, page: PageRead, onWarning?: (message: string) => void): Promise<PageKind> {
  const { kind } = await generateWithWarning(
    llm,
    { system: PAGE_KIND_SYSTEM, prompt: buildPageKindPrompt(page), schema: pageKindReply, temperature: 0.1 },
    onWarning,
  );
  return kind;
}

export function createActOnPage({ llm, enqueuePasted }: ActOnPageDeps) {
  return async (slug: string, page: PageRead): Promise<Outcome<PageAnswer>> => {
    let warning: string | undefined;
    const kind = await readPageKind(llm(), page, (message) => (warning = message));
    const extra = warning === undefined ? {} : { warning };
    if (kind !== "posting") return ok({ kind, ...extra });
    const read = readNewRunStart({ posting: page.text, url: page.url });
    if ("error" in read) return ok({ kind, error: read.error, ...extra });
    const queued = await enqueuePasted(slug, read.start);
    return ok(queued.ok ? { kind, runId: queued.value.runId, ...extra } : { kind, error: queued.error, ...extra });
  };
}
