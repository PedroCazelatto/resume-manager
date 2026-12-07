import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import type { FetchedPosting } from "@/ports/job-fetcher";
import { archiveApplication } from "./archive";
import { readHome, runRegistry } from "@/composition/runs";
import { enqueueLinks } from "./run";
import { copyExampleProfile } from "@/adapters/fs/example-profile.testing";

// The list of resumes read from a scratch copy of the fictional profile (Art. III.5). Nothing is
// fetched and the model is never reached, so no test touches the network (Art. IX.2).
const app = vi.hoisted(() => ({ profilesDir: "" }));

vi.mock("@/composition/profiles", () => ({ profileRepository: () => createFsProfileRepository(app.profilesDir) }));
vi.mock("@/app/profiles", () => ({ readSelectedProfile: async () => "jane-doe" }));
vi.mock("@/adapters/http/job-fetcher", () => ({
  createJobFetcher: () => ({ fetchPosting: () => new Promise<FetchedPosting>(() => {}) }),
}));
vi.mock("@/composition/llm", () => ({
  llmClient: () => {
    throw new Error("No model in these tests.");
  },
}));

/** The example application whose generation finished, and the one that has no verification.md. */
const FINISHED = "2026-11-10-globex-ltd-senior-backend-engineer";
const UNFINISHED = "2026-11-10-globex-corporation-senior-backend-engineer";
const INDEED = "https://ie.indeed.com/viewjob?jk=1";
/** The finished one was fetched later on the same day, so it is listed first. */
const [NEWEST, OLDEST] = [FINISHED, UNFINISHED];

let profileDir: string;

beforeEach(async () => {
  app.profilesDir = await mkdtemp(path.join(tmpdir(), "resume-home-"));
  profileDir = path.join(app.profilesDir, "jane-doe");
  await copyExampleProfile(profileDir, { applications: true });
  delete (globalThis as { resumeRuns?: unknown }).resumeRuns;
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(app.profilesDir, { recursive: true, force: true });
});

describe("readHome (F55)", () => {
  it("lists the finished application as a draft and the unfinished one as cancelled, newest first, after a restart", async () => {
    const { runs, list } = await readHome("jane-doe");

    expect(runs).toEqual([]);
    expect(list).toEqual([NEWEST, OLDEST].map((key) => expect.objectContaining({ key })));
    expect(list.find((card) => card.key === UNFINISHED)).toMatchObject({ title: "Senior Backend Engineer", company: "Globex Corporation", state: "cancelled", main: "try-again" });
    // The example's draft has open failed checks, and still offers View PDF (F66); being done, it can be regenerated (F64).
    expect(list.find((card) => card.key === FINISHED)).toMatchObject({ title: "Senior Backend Engineer", company: "Globex Ltd", state: "draft", tone: "blue", actions: ["view-pdf", "regenerate"], main: "view-pdf" });
  });

  it("adds the runs in memory: an Indeed link that needs its text comes first", async () => {
    await enqueueLinks([{ line: 1, text: INDEED, url: INDEED }]);
    const [run] = runRegistry().list("jane-doe");

    const { runs, list } = await readHome("jane-doe");

    expect(runs).toEqual([expect.objectContaining({ runId: run.runId, stop: "cancel" })]);
    expect(list[0]).toMatchObject({ key: run.applicationId, runId: run.runId, url: INDEED, state: "needs the posting's text", main: "cancel", actions: ["cancel", "paste"] });
    expect(list).toHaveLength(3);
  });

  it("lists an archived application like any other while archiving is disabled (F56)", async () => {
    await archiveApplication(UNFINISHED);

    const { list } = await readHome("jane-doe");

    expect(list.find((card) => card.key === UNFINISHED)).toMatchObject({ state: "cancelled", actions: ["try-again"] });
  });

  it("lists a folder with an invalid job.md as having problems, and skips an empty one (Art. IV.6)", async () => {
    await writeFile(path.join(profileDir, "applications", FINISHED, "job.md"), "no frontmatter");
    await mkdir(path.join(profileDir, "applications", "3f2b8c1e-5a7d-4c9e-9b1a-2d6e8f0c4a73"));

    const { list } = await readHome("jane-doe");

    expect(list.map((card) => card.key).sort()).toEqual([UNFINISHED, FINISHED].sort());
    expect(list.find((card) => card.key === FINISHED)).toMatchObject({ state: "has problems", actions: [], main: null });
  });

  it("never lists another profile's applications or runs (Art. III.7)", async () => {
    const other = path.join(app.profilesDir, "john-roe");
    await cp(profileDir, other, { recursive: true });
    await rm(path.join(profileDir, "applications"), { recursive: true });
    runRegistry().enqueue("john-roe", "retry", { start: { id: FINISHED } });

    const { runs, list } = await readHome("jane-doe");

    expect(runs).toEqual([]);
    expect(list).toEqual([]);
  });
});
