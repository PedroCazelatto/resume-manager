import { beforeEach, describe, expect, it, vi } from "vitest";
import { LlmError } from "@/ports/llm-client";
import { POST } from "./route";

// The use case is replaced: no model is called and nothing is queued (Art. IX.2).
const mocks = vi.hoisted(() => ({ actOnPage: vi.fn(), profile: "jane-doe" as string | null }));

vi.mock("@/composition/extension", () => ({ actOnPage: mocks.actOnPage }));
vi.mock("@/app/http", async (original) => ({
  ...(await original<typeof import("@/app/http")>()),
  selectedProfile: async () =>
    mocks.profile ? { slug: mocks.profile } : { error: Response.json({ error: "Choose a profile first." }, { status: 400 }) },
}));

const PAGE = { url: "https://ie.indeed.com/viewjob?jk=1", title: "Backend Engineer", text: "We are hiring.", fields: [] };
const HEADER = { "X-Resume-Manager": "extension", "Content-Type": "application/json" };

const post = (body: unknown, headers: Record<string, string> = HEADER) =>
  POST(new Request("http://127.0.0.1:3000/api/extension/page", { method: "POST", headers, body: JSON.stringify(body) }));

describe("POST /api/extension/page (F45)", () => {
  beforeEach(() => {
    mocks.actOnPage.mockReset();
    mocks.profile = "jane-doe";
  });

  it("refuses a request without the extension's header, so no website can call it (Art. III.6)", async () => {
    const response = await post(PAGE, { "Content-Type": "application/json" });

    expect(response.status).toBe(403);
    expect(mocks.actOnPage).not.toHaveBeenCalled();
  });

  it("hands the page to the use case for the selected profile, and answers what it did", async () => {
    mocks.actOnPage.mockResolvedValue({ ok: true, value: { kind: "posting", runId: "run-1" } });

    const response = await post(PAGE);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "posting", runId: "run-1" });
    expect(mocks.actOnPage).toHaveBeenCalledWith("jane-doe", PAGE);
  });

  it("refuses a page it can't read, and when no profile is selected", async () => {
    expect((await post({ ...PAGE, url: "chrome://settings" })).status).toBe(400);
    mocks.profile = null;
    expect((await post(PAGE)).status).toBe(400);
    expect(mocks.actOnPage).not.toHaveBeenCalled();
  });

  it("answers the model's error with 502", async () => {
    mocks.actOnPage.mockRejectedValue(new LlmError("unreachable", "Can't reach Ollama."));

    const response = await post(PAGE);

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Can't reach Ollama." });
  });
});
