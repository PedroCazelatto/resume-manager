import { describe, expect, it, vi } from "vitest";
import { assembleProfile, type Profile } from "../../domain/profile/profile";
import type { PageRead } from "../../domain/page/schemas";
import { LlmError, type LlmClient, type LlmRequest } from "../../ports/llm-client";
import type { ProfileRepository } from "../../ports/profile-repository";
import { fail, ok } from "../outcome";
import { createActOnPage, type ActOnPageDeps } from "./act-on-page";

const PAGE: PageRead = {
  url: "https://ie.indeed.com/viewjob?jk=1",
  title: "Backend Engineer - Globex",
  text: "Backend Engineer at Globex. Apply by sending your CV.",
  fields: [],
};
const FORM: PageRead = {
  url: "https://boards.greenhouse.io/globex/jobs/1",
  title: "Apply",
  text: "Apply for Backend Engineer",
  fields: [
    { id: 0, kind: "text", inputType: "email", label: "Email", required: true, filled: false },
    { id: 1, kind: "text", label: "Salary expectations", required: false, filled: false },
    { id: 2, kind: "text", label: "Name", required: true, filled: true },
  ],
};

function profile(): Profile {
  const result = assembleProfile([
    { file: "personal.md", source: "---\nname: Jane Doe\nemail: jane.doe@example.com\nlocation: { city: Dublin, country: Ireland }\n---\n" },
    { file: "summary.md", source: "---\n---\nBackend developer.\n" },
    { file: "skills.md", source: "---\nrejected: [Kubernetes]\n---\n## Languages\n- TypeScript\n" },
    { file: "languages.md", source: "---\nlanguages: [{ name: English, level: C1 }]\n---\n" },
  ]);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.profile;
}

/** A mocked model answering the page's kind, then the form (Art. IX.2), keeping what it got. */
function model(kind: string, answers: unknown[] = [], contextTokens = 100_000) {
  const requests: LlmRequest<unknown>[] = [];
  const llm: LlmClient = {
    model: "test",
    contextTokens,
    generate: async <T,>(request: LlmRequest<T>) => {
      requests.push(request as LlmRequest<unknown>);
      return request.schema.parse(requests.length === 1 ? { kind } : { answers });
    },
  };
  return { llm, requests };
}

function deps(llm: LlmClient, extra: Partial<ActOnPageDeps> = {}): ActOnPageDeps {
  const profiles = { loadProfile: async () => ({ ok: true as const, profile: profile() }) } as unknown as ProfileRepository;
  return { withModel: (work) => work(llm), profiles: () => profiles, enqueuePasted: vi.fn(), ...extra };
}

describe("Use this page (F45, F77)", () => {
  it("starts a resume from a posting's text and address, as New resume does", async () => {
    const { llm, requests } = model("posting");
    const enqueuePasted = vi.fn(async () => ok({ runId: "run-1" }));
    const onKind = vi.fn();

    const answer = await createActOnPage(deps(llm, { enqueuePasted }))("jane-doe", PAGE, onKind);

    expect(answer).toEqual(ok({ kind: "posting", runId: "run-1" }));
    expect(onKind).toHaveBeenCalledWith("posting");
    expect(enqueuePasted).toHaveBeenCalledWith("jane-doe", { posting: PAGE.text, url: PAGE.url });
    expect(requests).toHaveLength(1);
    expect(requests[0].temperature).toBeLessThanOrEqual(0.2);
  });

  it("says why a posting wasn't added, such as a link the profile already has (decision 14)", async () => {
    const { llm } = model("posting");
    const actOnPage = createActOnPage(deps(llm, { enqueuePasted: async () => fail("conflict", "Nothing was added: it is already saved.") }));

    expect(await actOnPage("jane-doe", PAGE)).toEqual(ok({ kind: "posting", error: "Nothing was added: it is already saved." }));
  });

  it("starts nothing on a page that is neither", async () => {
    const enqueuePasted = vi.fn();
    expect(await createActOnPage(deps(model("other").llm, { enqueuePasted }))("jane-doe", PAGE)).toEqual(ok({ kind: "other" }));
    expect(enqueuePasted).not.toHaveBeenCalled();
  });

  it("answers a form's empty fields from the profile in the same turn at the model, and starts no resume (F77)", async () => {
    const { llm, requests } = model("form", [
      { field: 0, value: "jane.doe@example.com", kind: "profile", sources: ["personal.md"], employers: [], institutions: [] },
      { field: 1, value: null, kind: "none", sources: [], employers: [], institutions: [] },
    ]);
    const enqueuePasted = vi.fn();
    const turns = vi.fn();
    const onKind = vi.fn();
    const actOnPage = createActOnPage(deps(llm, { enqueuePasted, withModel: (work) => (turns(), work(llm)) }));

    const answer = await actOnPage("jane-doe", FORM, onKind);

    expect(turns).toHaveBeenCalledTimes(1);
    expect(onKind).toHaveBeenCalledWith("form");
    expect(enqueuePasted).not.toHaveBeenCalled();
    expect(answer).toEqual(
      ok({
        kind: "form",
        plan: {
          fill: [{ field: 0, kind: "text", label: "Email", value: "jane.doe@example.com", answer: "profile", sources: ["personal.md"], problems: [] }],
          notInProfile: [{ field: 1, label: "Salary expectations" }],
          notAnswered: [],
          byHand: [],
          leftAlone: [{ field: 2, label: "Name" }],
        },
      }),
    );
    // The fields already filled aren't asked; the profile goes in without its rejected skills (Art. II.3).
    const prompt = requests[1].prompt;
    expect(prompt).toContain("Field 0 (text field, email, required): Email");
    expect(prompt).not.toContain("Field 2");
    expect(prompt).toContain('<file path="personal.md">');
    expect(prompt).not.toContain("Kubernetes");
    // Profile only: the page's own text isn't in the filling prompt.
    expect(prompt).not.toContain("Apply for Backend Engineer");
  });

  it("doesn't call the model again when every field already holds a value", async () => {
    const { llm, requests } = model("form");
    const page = { ...FORM, fields: [FORM.fields[2]] };

    const answer = await createActOnPage(deps(llm))("jane-doe", page);

    expect(requests).toHaveLength(1);
    expect(answer.ok && answer.value.kind === "form" && "plan" in answer.value && answer.value.plan.leftAlone).toEqual([{ field: 2, label: "Name" }]);
  });

  it("refuses to fill from a profile with problems", async () => {
    const profiles = { loadProfile: async () => ({ ok: false as const, errors: [] }) } as unknown as ProfileRepository;
    const actOnPage = createActOnPage(deps(model("form").llm, { profiles: () => profiles }));

    expect(await actOnPage("jane-doe", FORM)).toEqual(ok({ kind: "form", error: "Fix the profile's problems first." }));
  });

  it("passes on the first context-size warning (F40)", async () => {
    const answer = await createActOnPage(deps(model("other", [], 10).llm))("jane-doe", PAGE);
    expect(answer.ok && answer.value.warning).toContain("context window");
  });

  it("lets the model's error through, and starts nothing", async () => {
    const enqueuePasted = vi.fn();
    const llm: LlmClient = { model: "test", contextTokens: 1000, generate: () => Promise.reject(new LlmError("unreachable", "Can't reach Ollama.")) };

    await expect(createActOnPage(deps(llm, { enqueuePasted }))("jane-doe", PAGE)).rejects.toThrow("Can't reach Ollama.");
    expect(enqueuePasted).not.toHaveBeenCalled();
  });
});
