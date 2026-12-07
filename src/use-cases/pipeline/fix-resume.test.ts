import { describe, expect, it } from "vitest";
import type { LlmClient, LlmRequest } from "../../ports/llm-client";
import { assembleProfile, type Profile } from "../../domain/profile/profile";
import { resumeFixture } from "../../domain/resume/fixture.testing";
import type { ResumeFile } from "../../domain/resume/schema";
import type { Failure } from "../../domain/verification/schema";
import { fixResume } from "./fix-resume";

const ACME = "experience/2023-01-acme-senior-developer.md";

function profile(): Profile {
  const result = assembleProfile([
    { file: "personal.md", source: "---\nname: Jane Doe\nemail: jane.doe@example.com\nlocation: { city: Dublin, country: Ireland }\n---\n" },
    { file: "summary.md", source: "---\n---\nBackend developer.\n" },
    { file: "skills.md", source: "---\nrejected: [Kubernetes]\n---\n## Languages\n- TypeScript\n" },
    { file: "languages.md", source: "---\nlanguages: [{ name: English, level: C1 }]\n---\n" },
    { file: ACME, source: "---\ncompany: Acme\nrole: Senior Developer\nstart: 2023-01\nend: present\n---\n- Cut API latency.\n" },
  ]);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.profile;
}

const resume = (): ResumeFile => ({
  ...resumeFixture(),
  generated_at: "2026-11-10T10:05:00.000Z",
  model: "fake-model",
  template: "ireland",
  language: "en",
  status: "draft",
  inferences: [],
});

const bullet: Failure = {
  check: "review",
  where: "experience[0].bullets[0]",
  claim: "Cut p95 API latency from 800 ms to 120 ms.",
  quote: "from 800 ms to 120 ms",
  problem: "Claims latency figures.",
  dismissed: false,
};

function fakeLlm(answer: unknown) {
  const requests: LlmRequest<unknown>[] = [];
  const llm: LlmClient = {
    model: "fix-model",
    contextTokens: 1_000_000,
    async generate<T>(request: LlmRequest<T>): Promise<T> {
      requests.push(request as LlmRequest<unknown>);
      return request.schema.parse(answer);
    },
  };
  return { llm, requests };
}

const run = (llm: LlmClient, failures: Failure[]) =>
  fixResume({ llm, profile: profile(), resume: resume(), failures, now: () => new Date("2026-11-10T10:10:00.000Z") });

describe("fixResume (F68)", () => {
  it("rewords a line and dates each change with the model's name", async () => {
    const { llm } = fakeLlm({ fixes: { "experience[0].bullets[0]": { remove: false, value: "Cut API latency." } } });

    const fixed = await run(llm, [bullet]);

    expect(fixed.resume.experience[0].bullets).toEqual(["Cut API latency."]);
    expect(fixed.fixes).toEqual([
      {
        where: "experience[0].bullets[0]",
        problem: "Claims latency figures.",
        before: "Cut p95 API latency from 800 ms to 120 ms.",
        after: "Cut API latency.",
        fixed_at: "2026-11-10T10:10:00.000Z",
        model: "fix-model",
      },
    ]);
  });

  it("ignores a reply's change to a place no open failure names", async () => {
    const { llm } = fakeLlm({
      fixes: { "experience[0].bullets[0]": { remove: false, value: "Cut API latency." }, summary: { value: "Made up." }, "education[0]": { remove: true } },
    });

    const fixed = await run(llm, [bullet]);

    expect(fixed.resume.summary).toBe("Backend developer since 2019.");
    expect(fixed.resume.education).toEqual(resume().education);
    expect(fixed.fixes.map((fix) => fix.where)).toEqual(["experience[0].bullets[0]"]);
  });

  it("never sends a dismissed failure, and makes no model call when nothing is open", async () => {
    const { llm, requests } = fakeLlm({ fixes: {} });

    expect(await run(llm, [{ ...bullet, dismissed: true }])).toEqual({ resume: resume(), fixes: [] });
    expect(requests).toHaveLength(0);
  });

  it("sends the failure with its quote and cited files, and the profile without the rejected skills", async () => {
    const { llm, requests } = fakeLlm({ fixes: { "experience[0].bullets[0]": { remove: true } } });

    await run(llm, [bullet]);

    const { prompt, temperature } = requests[0];
    expect(prompt).toContain("  quotes:\n    - from 800 ms to 120 ms\n  sources:\n    - " + ACME);
    expect(prompt).not.toContain("rejected");
    expect(temperature).toBeLessThanOrEqual(0.2);
  });

  it("only accepts sources that are files of the profile", async () => {
    const sources: Failure = { ...bullet, check: "deterministic", where: "experience[0].sources", claim: "x.md", problem: "cites a file that isn't in the profile" };

    await expect(run(fakeLlm({ fixes: { "experience[0].sources": { value: ["made-up.md"] } } }).llm, [sources])).rejects.toThrow();
    expect((await run(fakeLlm({ fixes: { "experience[0].sources": { value: [ACME] } } }).llm, [sources])).resume.experience[0].sources).toEqual([ACME]);
  });
});
