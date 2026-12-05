import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import type { LlmClient, LlmRequest } from "@/ports/llm-client";
import type { ProfileRepository } from "@/ports/profile-repository";
import { writeImpliedSkill } from "@/use-cases/profile/write-skill";

// A scratch copy of the fictional profile (Art. III.5); the model is mocked (Art. IX.2).

let dir: string;
let store: ProfileRepository;
const skillsFile = () => readFile(path.join(dir, "jane-doe", "skills.md"), "utf8");

function fakeLlm(heading: unknown, during?: () => Promise<void>) {
  const requests: LlmRequest<unknown>[] = [];
  const llm: LlmClient = {
    model: "fake-model",
    contextTokens: 1_000_000,
    async generate<T>(request: LlmRequest<T>): Promise<T> {
      requests.push(request as LlmRequest<unknown>);
      await during?.();
      return request.schema.parse({ heading });
    },
  };
  return { llm, requests };
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "write-skill-"));
  await cp(path.resolve("example-profiles/jane-doe"), path.join(dir, "jane-doe"), {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}applications`),
  });
  store = createFsProfileRepository(dir);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("writeImpliedSkill (F63)", () => {
  it("adds the skill as one bullet under the file's heading the model picks, and changes nothing else", async () => {
    const before = await skillsFile();
    const { llm, requests } = fakeLlm("cloud and INFRASTRUCTURE");

    await writeImpliedSkill({ llm, store, slug: "jane-doe", skill: "Kubernetes" });

    expect(await skillsFile()).toBe(before.replace("- Docker\n", "- Docker\n- Kubernetes\n"));
    // The model gets the file's body, without its frontmatter, and the skill, each delimited.
    expect(requests[0].prompt).toContain("<skills_file>\n## Languages\n- TypeScript");
    expect(requests[0].prompt).toContain("<skill>\nKubernetes\n</skill>");
    expect(requests[0].system).toContain("Prefer one of the file's headings");
  });

  it("starts a new section at the end of the file when the model names a heading the file doesn't have", async () => {
    const before = await skillsFile();
    const { llm } = fakeLlm("Containers");

    await writeImpliedSkill({ llm, store, slug: "jane-doe", skill: "Kubernetes" });

    expect(await skillsFile()).toBe(`${before}\n## Containers\n- Kubernetes\n`);
  });

  it("asks nothing and writes nothing when skills.md lists the skill already", async () => {
    const before = await skillsFile();
    const { llm, requests } = fakeLlm("Data");

    await writeImpliedSkill({ llm, store, slug: "jane-doe", skill: "lambda" });

    expect(requests).toEqual([]);
    expect(await skillsFile()).toBe(before);
  });

  it("reads the file again after the model answers, keeping a change made meanwhile and not adding the skill twice", async () => {
    const before = await skillsFile();
    const edited = before.replace("- Redis\n", "- Redis\n- Kubernetes\n");
    const { llm } = fakeLlm("Data", () => writeFile(path.join(dir, "jane-doe", "skills.md"), edited));

    await writeImpliedSkill({ llm, store, slug: "jane-doe", skill: "Kubernetes" });

    expect(await skillsFile()).toBe(edited);
  });

  it("takes only a one-line heading from the model", async () => {
    const { llm } = fakeLlm("Data\n- Injected");

    await expect(writeImpliedSkill({ llm, store, slug: "jane-doe", skill: "Kubernetes" })).rejects.toThrow();
  });

  it("fails, writing nothing, while the profile has problems", async () => {
    await writeFile(path.join(dir, "jane-doe", "personal.md"), "---\nname: Jane Doe\n---\n");
    const before = await skillsFile();
    const { llm, requests } = fakeLlm("Data");

    await expect(writeImpliedSkill({ llm, store, slug: "jane-doe", skill: "Kubernetes" })).rejects.toThrow("Fix the profile's problems first.");
    expect(requests).toEqual([]);
    expect(await skillsFile()).toBe(before);
  });
});
