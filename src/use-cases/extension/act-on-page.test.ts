import { describe, expect, it, vi } from "vitest";
import type { PageRead } from "../../domain/page/schemas";
import { LlmError, type LlmClient, type LlmRequest } from "../../ports/llm-client";
import { fail, ok } from "../outcome";
import { createActOnPage } from "./act-on-page";

const PAGE: PageRead = {
  url: "https://ie.indeed.com/viewjob?jk=1",
  title: "Backend Engineer - Globex",
  text: "Backend Engineer at Globex. Apply by sending your CV.",
  fields: [],
};

/** A mocked model that answers `kind`, and keeps the request it got (Art. IX.2). */
function model(kind: string, contextTokens = 100_000) {
  const requests: LlmRequest<unknown>[] = [];
  const llm: LlmClient = {
    model: "test",
    contextTokens,
    generate: async <T,>(request: LlmRequest<T>) => {
      requests.push(request as LlmRequest<unknown>);
      return request.schema.parse({ kind });
    },
  };
  return { llm, requests };
}

describe("Use this page (F45)", () => {
  it("starts a resume from a posting's text and address, as New resume does", async () => {
    const { llm, requests } = model("posting");
    const enqueuePasted = vi.fn(async () => ok({ runId: "run-1" }));
    const actOnPage = createActOnPage({ llm: () => llm, enqueuePasted });

    const answer = await actOnPage("jane-doe", PAGE);

    expect(answer).toEqual(ok({ kind: "posting", runId: "run-1" }));
    expect(enqueuePasted).toHaveBeenCalledWith("jane-doe", { posting: PAGE.text, url: PAGE.url });
    expect(requests[0].temperature).toBeLessThanOrEqual(0.2);
  });

  it("says why a posting wasn't added, such as a link the profile already has (decision 14)", async () => {
    const { llm } = model("posting");
    const actOnPage = createActOnPage({ llm: () => llm, enqueuePasted: async () => fail("conflict", "Nothing was added: it is already saved.") });

    expect(await actOnPage("jane-doe", PAGE)).toEqual(ok({ kind: "posting", error: "Nothing was added: it is already saved." }));
  });

  it("starts nothing on a form or on another page", async () => {
    for (const kind of ["form", "other"] as const) {
      const enqueuePasted = vi.fn();
      const actOnPage = createActOnPage({ llm: () => model(kind).llm, enqueuePasted });

      expect(await actOnPage("jane-doe", PAGE)).toEqual(ok({ kind }));
      expect(enqueuePasted).not.toHaveBeenCalled();
    }
  });

  it("passes on the context-size warning (F40)", async () => {
    const { llm } = model("other", 10);
    const actOnPage = createActOnPage({ llm: () => llm, enqueuePasted: vi.fn() });

    const answer = await actOnPage("jane-doe", PAGE);

    expect(answer.ok && answer.value.warning).toContain("context window");
  });

  it("lets the model's error through, and starts nothing", async () => {
    const enqueuePasted = vi.fn();
    const llm: LlmClient = { model: "test", contextTokens: 1000, generate: () => Promise.reject(new LlmError("unreachable", "Can't reach Ollama.")) };
    const actOnPage = createActOnPage({ llm: () => llm, enqueuePasted });

    await expect(actOnPage("jane-doe", PAGE)).rejects.toThrow("Can't reach Ollama.");
    expect(enqueuePasted).not.toHaveBeenCalled();
  });
});
