import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import type { ProfileRepository } from "@/ports/profile-repository";
import { createFsTemplateRepository } from "@/adapters/fs/template-repository";
import { parseFrontmatter, stringifyFrontmatter } from "@/domain/shared/markdown/frontmatter";
import { contentYaml } from "@/domain/resume/edit";
import { resumeFixture } from "@/domain/resume/fixture.testing";
import type { ResumeFile } from "@/domain/resume/schema";
import type { Failure, Verification } from "@/domain/verification/schema";
import { previewResume, saveResume, setFailureDismissed } from "./actions";
import { copyExampleProfile } from "@/adapters/fs/example-profile.testing";

// The actions run against a scratch copy of the fictional profile (Art. III.5); the
// cookie and the cache are replaced.
const app = vi.hoisted(() => ({
  profilesDir: "",
  templatesDir: "",
  selected: "jane-doe" as string | null,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/composition/profiles", () => ({ profileRepository: () => createFsProfileRepository(app.profilesDir) }));
vi.mock("@/app/profiles", () => ({ readSelectedProfile: async () => app.selected }));
vi.mock("@/composition/templates", () => ({ templateRepository: () => createFsTemplateRepository(app.templatesDir) }));

const ACME = "experience/2023-01-acme-senior-developer.md";
const INITECH = "experience/2019-03-initech-software-developer.md";

// The example profile's summary.md holds goals only, so the summary cites an experience file.
function content() {
  return { ...resumeFixture(), summary_sources: [INITECH] };
}
const TEMPLATE =
  '<script type="text/markdown" id="rules">- Summary: three sentences.</script><h1>{{name}}</h1><p>{{summary}}</p>{{#each skills}}{{#each items}}<i>{{this}}</i>{{/each}}{{/each}}';

const unsupported: Failure = {
  check: "review",
  where: "experience[0].bullets[0]",
  claim: "Cut p95 API latency from 800 ms to 120 ms.",
  problem: "The file says it was done by redesigning the caching layer.",
  dismissed: false,
};

function resume(): ResumeFile {
  return {
    ...content(),
    generated_at: "2026-11-10T10:05:00.000Z",
    model: "fake-model",
    template: "ireland",
    language: "en",
    status: "draft",
    inferences: [{ skill: "Kubernetes", sources: [ACME], reason: "EKS is managed Kubernetes.", status: "pending" }],
  };
}

function verification(failures: Failure[] = []): Verification {
  return {
    checked_at: "2026-11-10T10:06:00.000Z",
    review: { reviewed_at: "2026-11-10T10:09:00.000Z", model: "fake-model", current: true },
    failures,
  };
}

describe("application actions", () => {
  let store: ProfileRepository;
  let id: string;

  /** Creates an application; resume.md also carries a field the app doesn't know (Art. IV.7). */
  async function application(files: { resume?: ResumeFile; verification?: Verification | null } = {}) {
    id = "3f2b8c1e-5a7d-4c9e-9b1a-2d6e8f0c4a73";
    await store.createApplication("jane-doe", id, {
      "job.md": "---\nurl: https://jobs.example.com/1\nsource: jobs.example.com\n---\nGlobex is hiring.\n",
      "resume.md": stringifyFrontmatter({ ...(files.resume ?? resume()), my_note: "keep me" }),
      ...(files.verification === null
        ? {}
        : { "verification.md": stringifyFrontmatter(files.verification ?? verification()) }),
    });
  }

  async function read(file: "resume.md" | "verification.md") {
    const source = await store.readApplicationFile("jane-doe", id, file);
    const parsed = parseFrontmatter(source ?? "");
    if (!parsed.ok) throw new Error(`${file}: ${parsed.problem}`);
    return parsed.data as Record<string, unknown> & { failures: Failure[]; inferences: ResumeFile["inferences"] };
  }

  beforeEach(async () => {
    const root = await mkdtemp(path.join(tmpdir(), "resume-actions-"));
    app.profilesDir = path.join(root, "profiles");
    app.templatesDir = path.join(root, "templates");
    app.selected = "jane-doe";
    await copyExampleProfile(path.join(app.profilesDir, "jane-doe"));
    await mkdir(app.templatesDir);
    await writeFile(path.join(app.templatesDir, "ireland.html"), TEMPLATE);
    store = createFsProfileRepository(app.profilesDir);
  });

  afterEach(async () => {
    await rm(path.dirname(app.profilesDir), { recursive: true, force: true });
  });

  describe("setFailureDismissed", () => {
    const decided = () => ({ ...resume(), inferences: [] });

    it("dismisses a failure, then restores it, updating the status each time", async () => {
      await application({ resume: decided(), verification: verification([unsupported]) });

      await setFailureDismissed(id, 0, unsupported.where, true);
      expect((await read("verification.md")).failures).toMatchObject([{ dismissed: true }]);
      expect(await read("resume.md")).toMatchObject({ status: "ready", my_note: "keep me" });

      await setFailureDismissed(id, 0, unsupported.where, false);
      expect((await read("verification.md")).failures).toMatchObject([{ dismissed: false }]);
      expect(await read("resume.md")).toMatchObject({ status: "draft" });
    });

    it("makes a resume ready while an implied skill of it is still pending (F63)", async () => {
      await application({ verification: verification([unsupported]) });

      await setFailureDismissed(id, 0, unsupported.where, true);
      expect(await read("resume.md")).toMatchObject({ status: "ready", inferences: [{ skill: "Kubernetes", status: "pending" }] });
    });

    it("refuses when the page is older than the file", async () => {
      await application({ resume: decided(), verification: verification([unsupported]) });

      await expect(setFailureDismissed(id, 0, "summary", true)).rejects.toThrow("Reload the page");
      await expect(setFailureDismissed(id, 3, unsupported.where, true)).rejects.toThrow("Reload the page");
      expect((await read("verification.md")).failures).toMatchObject([{ dismissed: false }]);
    });
  });

  describe("previewResume", () => {
    it("renders edited content without saving it", async () => {
      await application();
      const edited = { ...content(), summary: "Edited <summary>." };

      const result = await previewResume(id, contentYaml(edited));

      expect(result).toMatchObject({ ok: true });
      if (!result.ok) return;
      expect(result.html).toContain("<p>Edited &lt;summary&gt;.</p>");
      // The pending implied skill stays out of the preview (Art. II.3).
      expect(result.html).not.toContain("Kubernetes");
      expect((await read("resume.md")).summary).toBe("Backend developer since 2019.");
    });

    it("reports content that doesn't fit the resume schema", async () => {
      await application();

      expect(await previewResume(id, "name: Jane Doe\n")).toMatchObject({ ok: false });
    });
  });

  describe("saveResume", () => {
    it("saves the content, checks it again and sends the resume back to draft", async () => {
      await application({ resume: { ...resume(), inferences: [], status: "ready" } });
      const edited = { ...content(), summary: "Backend developer with 7 years of experience." };

      expect(await saveResume(id, contentYaml(edited))).toEqual({ ok: true });

      expect(await read("resume.md")).toMatchObject({
        summary: "Backend developer with 7 years of experience.",
        status: "draft",
        generated_at: "2026-11-10T10:05:00.000Z",
        my_note: "keep me",
      });
      expect(await read("verification.md")).toMatchObject({
        review: { current: false },
        failures: [{ check: "deterministic", where: "summary", problem: `the number 7 isn't in ${INITECH}` }],
      });
    });

    it("keeps the experience in the order the user gave it (F75)", async () => {
      await application();
      const acme = content().experience[0];
      const initech = { role: "Software Developer", company: "Initech", start: "2019-03", end: "2022-12", bullets: [], sources: [INITECH] };
      const edited = { ...content(), experience: [initech, acme] };

      expect(await saveResume(id, contentYaml(edited))).toEqual({ ok: true });

      expect((await read("resume.md")).experience).toEqual([initech, acme]);
    });

    it("starts verification.md when the run never verified the resume", async () => {
      await application({ verification: null });

      expect(await saveResume(id, contentYaml(content()))).toEqual({ ok: true });

      const saved = await read("verification.md");
      expect(saved.failures).toEqual([]);
      expect(saved).not.toHaveProperty("review");
    });

    it("saves nothing when the content is invalid", async () => {
      await application();

      const result = await saveResume(id, "name: Jane Doe\nsummary: [unclosed\n");

      expect(result.ok).toBe(false);
      expect((await read("resume.md")).summary).toBe("Backend developer since 2019.");
    });
  });

  describe("every action", () => {
    it("refuses an invalid application name", async () => {
      await expect(setFailureDismissed("../../other", 0, unsupported.where, true)).rejects.toThrow("Invalid application name");
      await expect(saveResume("jane-doe", contentYaml(content()))).rejects.toThrow("Invalid application name");
    });

    it("needs a selected profile and an existing resume", async () => {
      await application();
      app.selected = null;
      await expect(setFailureDismissed(id, 0, unsupported.where, true)).rejects.toThrow("Choose a profile first.");

      app.selected = "jane-doe";
      await expect(setFailureDismissed("2026-11-10-initech-developer", 0, unsupported.where, true)).rejects.toThrow(
        "no resume yet",
      );
    });
  });
});
