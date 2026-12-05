import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import type { ProfileRepository } from "@/ports/profile-repository";
import { resumeFixture } from "@/domain/resume/fixture.testing";
import type { Inference, ResumeFile } from "@/domain/resume/schema";
import { parseFrontmatter, stringifyFrontmatter } from "@/domain/shared/markdown/frontmatter";
import type { Verification } from "@/domain/verification/schema";
import { createRunRegistry, type ExecuteRun, type RunRegistry } from "@/use-cases/runs/registry";
import { createImpliedSkills } from "@/use-cases/profile/implied-skills";

// A scratch copy of the fictional profile (Art. III.5), with fictional resumes; the skill runs'
// work is held by hand, so no model is called (Art. IX.2).

const ACME = "experience/2023-01-acme-senior-developer.md";
const OLD = "3f2b8c1e-5a7d-4c9e-9b1a-2d6e8f0c4a73";
const NEW = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

const pending = (skill: string, reason = "EKS is managed Kubernetes."): Inference => ({ skill, sources: [ACME], reason, status: "pending" });

function resume(generatedAt: string, inferences: Inference[]): ResumeFile {
  return { ...resumeFixture(), generated_at: generatedAt, model: "fake-model", template: "ireland", language: "en", status: "draft", inferences };
}

const VERIFIED: Verification = {
  checked_at: "2026-11-10T10:06:00.000Z",
  review: { reviewed_at: "2026-11-10T10:09:00.000Z", model: "fake-model", current: true },
  failures: [],
};

let dir: string;
let store: ProfileRepository;
let registry: RunRegistry;
let ends: Map<string, { resolve: () => void; reject: (error: Error) => void }>;
let operations: ReturnType<typeof createImpliedSkills>;

const skillsFile = () => readFile(path.join(dir, "jane-doe", "skills.md"), "utf8");

/** An application with a resume; resume.md also carries a field the app doesn't know (Art. IV.7). */
async function application(id: string, title: string, saved: ResumeFile) {
  await store.createApplication("jane-doe", id, {
    "job.md": `---\nurl: https://jobs.example.com/${id}\nsource: jobs.example.com\ntitle: ${title}\ncompany: Globex\n---\nGlobex is hiring.\n`,
    "resume.md": stringifyFrontmatter({ ...saved, my_note: "keep me" }),
    "verification.md": stringifyFrontmatter(VERIFIED),
  });
}

async function readResume(id: string) {
  const parsed = parseFrontmatter((await store.readApplicationFile("jane-doe", id, "resume.md")) ?? "");
  if (!parsed.ok) throw new Error(parsed.problem);
  return parsed.data as Record<string, unknown>;
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "implied-skills-"));
  await cp(path.resolve("example-profiles/jane-doe"), path.join(dir, "jane-doe"), {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}applications`),
  });
  store = createFsProfileRepository(dir);
  ends = new Map();
  const execute: ExecuteRun = (run) => new Promise((resolve, reject) => ends.set(run.runId, { resolve, reject }));
  registry = createRunRegistry(execute);
  operations = createImpliedSkills({ profiles: () => store, registry: () => registry });
  await application(OLD, "Backend Engineer", resume("2026-11-10T10:05:00.000Z", [pending("kubernetes", "Old reason.")]));
  await application(NEW, "Platform Engineer", resume("2026-11-20T10:05:00.000Z", [pending("Kubernetes"), pending("Terraform")]));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("the home page's implied skills (Art. II.3, F63)", () => {
  it("lists each pending skill once across the resumes, with the newest resume's reason, the resumes, and the cited files' text", async () => {
    // A resume whose resume.md is invalid is left out; its page names the problem.
    await store.createApplication("jane-doe", "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", { "job.md": "---\nurl: https://x.example\nsource: x.example\n---\nText.\n", "resume.md": "---\nstatus: maybe\n---\n" });

    const read = await operations.read("jane-doe");

    expect(read).toEqual({
      ok: true,
      value: {
        rows: [
          {
            skill: "Kubernetes",
            reason: "EKS is managed Kubernetes.",
            sources: [ACME],
            resumes: [
              { id: NEW, title: "Platform Engineer · Globex" },
              { id: OLD, title: "Backend Engineer · Globex" },
            ],
          },
          { skill: "Terraform", reason: "EKS is managed Kubernetes.", sources: [ACME], resumes: [{ id: NEW, title: "Platform Engineer · Globex" }] },
        ],
        files: { [ACME]: expect.stringContaining("company: Acme") },
      },
    });
  });

  it("approves a skill in every resume where it waits, brings their status up to date, and queues the run that writes it", async () => {
    const approved = await operations.approve("jane-doe", " KUBERNETES ");

    expect(approved).toEqual({ ok: true, value: { runId: expect.any(String) } });
    expect(await readResume(OLD)).toMatchObject({ status: "ready", my_note: "keep me", inferences: [{ skill: "kubernetes", status: "approved" }] });
    expect(await readResume(NEW)).toMatchObject({
      status: "ready",
      inferences: [
        { skill: "Kubernetes", status: "approved" },
        { skill: "Terraform", status: "pending" },
      ],
    });
    // The run writes the newest resume's spelling; it isn't a resume, so the list leaves it out.
    expect(registry.skillRuns("jane-doe")).toEqual([{ runId: approved.ok ? approved.value.runId : "", skill: "Kubernetes", status: "running" }]);
    expect(registry.list("jane-doe")).toEqual([]);
    expect(await operations.read("jane-doe")).toMatchObject({ ok: true, value: { rows: [{ skill: "Terraform" }] } });
  });

  it("rejects a skill in every resume where it waits and adds it to skills.md's rejected list, keeping the rest of the file", async () => {
    const before = await skillsFile();

    expect(await operations.reject("jane-doe", "kubernetes")).toEqual({ ok: true, value: undefined });

    expect(await readResume(OLD)).toMatchObject({ status: "ready", inferences: [{ status: "rejected" }] });
    expect(await readResume(NEW)).toMatchObject({ inferences: [{ skill: "Kubernetes", status: "rejected" }, { status: "pending" }] });
    expect(await skillsFile()).toBe(before.replace("---\n---\n", "---\nrejected:\n  - Kubernetes\n---\n"));
    expect(registry.skillRuns("jane-doe")).toEqual([]);
  });

  it("refuses a skill that doesn't wait for a decision, changing nothing", async () => {
    const before = await skillsFile();

    expect(await operations.approve("jane-doe", "Rust")).toMatchObject({ ok: false, problem: "conflict" });
    expect(await operations.reject("jane-doe", "Rust")).toMatchObject({ ok: false, problem: "conflict" });
    expect(await operations.approve("jane-doe", " ")).toMatchObject({ ok: false, problem: "invalid" });
    expect(await skillsFile()).toBe(before);
    expect(registry.skillRuns("jane-doe")).toEqual([]);
  });

  it("does nothing while the profile has problems", async () => {
    await writeFile(path.join(dir, "jane-doe", "personal.md"), "---\nname: Jane Doe\n---\n");

    expect(await operations.read("jane-doe")).toMatchObject({ ok: false, problem: "invalid" });
    expect(await operations.approve("jane-doe", "Kubernetes")).toMatchObject({ ok: false, problem: "invalid" });
    expect(await operations.reject("jane-doe", "Kubernetes")).toMatchObject({ ok: false, problem: "invalid" });
    expect(await readResume(NEW)).toMatchObject({ inferences: [{ status: "pending" }, { status: "pending" }] });
  });

  it("tries a failed skill run again once, and only the profile's own", async () => {
    const approved = await operations.approve("jane-doe", "Kubernetes");
    const runId = approved.ok ? approved.value.runId : "";
    ends.get(runId)!.reject(new Error("Couldn't add the skill to skills.md."));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(registry.skillRuns("jane-doe")).toEqual([{ runId, skill: "Kubernetes", status: "failed", error: "Couldn't add the skill to skills.md." }]);

    expect(operations.retry("john-doe", runId)).toMatchObject({ ok: false, problem: "unknown" });
    const again = operations.retry("jane-doe", runId);

    expect(again).toEqual({ ok: true, value: { runId: expect.any(String) } });
    expect(registry.skillRuns("jane-doe")).toEqual([{ runId: again.ok ? again.value.runId : "", skill: "Kubernetes", status: "running" }]);
    expect(operations.retry("jane-doe", runId)).toMatchObject({ ok: false, problem: "conflict" });
  });
});
