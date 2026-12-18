import { z } from "zod";
import type { FormPlan } from "../../domain/page/fill";
import { PAGE_KINDS, type PageKind, type PageRead } from "../../domain/page/schemas";
import { readNewRunStart } from "../../domain/posting/start";
import type { LlmClient } from "../../ports/llm-client";
import type { ProfileRepository } from "../../ports/profile-repository";
import { ok, type Outcome } from "../outcome";
import { generateWithWarning } from "../pipeline/llm";
import { buildPageKindPrompt, PAGE_KIND_SYSTEM } from "../prompts/page-kind";
import type { Queued } from "../runs/operations";
import { fillForm } from "./fill-form";

// "Use this page" in the browser extension's side panel (F45, F77): the model says what kind of
// page the user is on. A posting without a form starts a resume from the page's text and
// address, exactly as "New resume" does (decisions 2, 4 and 14). A form is answered from the
// profile in the same turn at the model, so no waiting resume slips in between the two calls.

/** What the side panel shows after "Use this page". `warning` is the first context-size warning (F40). */
export type PageAnswer =
  | { kind: "posting"; runId: string; warning?: string }
  | { kind: "posting"; error: string; warning?: string }
  | { kind: "form"; plan: FormPlan; warning?: string }
  | { kind: "form"; error: string; warning?: string }
  | { kind: "other"; warning?: string };

export interface ActOnPageDeps {
  /** One turn at the model for the extension, ahead of the queue; every call made in it follows at once (F45, F77). */
  withModel: <T>(work: (llm: LlmClient) => Promise<T>) => Promise<T>;
  profiles: () => ProfileRepository;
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

/** `onKind` hears the page's kind as soon as the model says it, so the side panel can show the next step. */
export function createActOnPage({ withModel, profiles, enqueuePasted }: ActOnPageDeps) {
  return async (slug: string, page: PageRead, onKind?: (kind: PageKind) => void): Promise<Outcome<PageAnswer>> => {
    let warning: string | undefined;
    const warn = (message: string) => (warning ??= message);
    const extra = () => (warning === undefined ? {} : { warning });

    const read = await withModel(async (llm): Promise<{ kind: PageKind; plan?: FormPlan; error?: string }> => {
      const kind = await readPageKind(llm, page, warn);
      onKind?.(kind);
      if (kind !== "form") return { kind };
      const loaded = await profiles().loadProfile(slug);
      if (!loaded.ok) return { kind, error: "Fix the profile's problems first." };
      return { kind, plan: await fillForm(llm, loaded.profile, page.fields, warn) };
    });

    if (read.kind === "other") return ok({ kind: "other", ...extra() });
    if (read.kind === "form") {
      return ok(read.plan ? { kind: "form", plan: read.plan, ...extra() } : { kind: "form", error: read.error ?? "The form wasn't filled.", ...extra() });
    }
    const start = readNewRunStart({ posting: page.text, url: page.url });
    if ("error" in start) return ok({ kind: "posting", error: start.error, ...extra() });
    const queued = await enqueuePasted(slug, start.start);
    return ok(queued.ok ? { kind: "posting", runId: queued.value.runId, ...extra() } : { kind: "posting", error: queued.error, ...extra() });
  };
}
