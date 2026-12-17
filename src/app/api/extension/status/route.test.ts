import { describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({ profile: "jane-doe" as string | null }));

vi.mock("@/composition/profiles", () => ({ profileRepository: () => ({ listProfiles: async () => ({ slugs: ["jane-doe"], invalidNames: [] }) }) }));
vi.mock("@/app/profiles", () => ({ readSelectedProfile: async () => mocks.profile }));

const get = (headers: Record<string, string> = { "X-Resume-Manager": "extension" }) =>
  GET(new Request("http://127.0.0.1:3000/api/extension/status", { headers }));

describe("GET /api/extension/status (F45)", () => {
  it("answers the profile selected in the app", async () => {
    mocks.profile = "jane-doe";
    expect(await (await get()).json()).toEqual({ profile: "jane-doe" });
  });

  it("answers null when no profile is selected", async () => {
    mocks.profile = null;
    expect(await (await get()).json()).toEqual({ profile: null });
  });

  it("refuses a request without the extension's header (Art. III.6)", async () => {
    expect((await get({})).status).toBe(403);
  });
});
