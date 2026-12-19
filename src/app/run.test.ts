import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import type { FetchedPosting } from "@/ports/job-fetcher";
import type { ListedLink } from "@/domain/posting/links";
import { isUuidApplicationId } from "@/domain/job-application/folder";
import { parseFrontmatter, patchFrontmatter } from "@/domain/shared/markdown/frontmatter";
import { archiveRun } from "./archive";
import { readHome, runRegistry } from "@/composition/runs";
import {
  enqueueLinks,
  enqueuePasted,
  enqueueRun,
  pasteApplication,
  pasteRun,
  redoApplication,
  regenerateApplication,
  retryApplication,
  verifyAgain,
} from "./run";
import { copyExampleProfile } from "@/adapters/fs/example-profile.testing";

// enqueueLinks runs against a scratch copy of the fictional profile (Art. III.5). The fetcher
// is answered by hand and the model is never reached, so no test touches the network (Art. IX.2).
const app = vi.hoisted(() => ({
  profilesDir: "",
  modelHangs: false,
  asked: [] as string[],
  answers: new Map<string, (result: FetchedPosting) => void>(),
}));

vi.mock("@/composition/profiles", () => ({ profileRepository: () => createFsProfileRepository(app.profilesDir) }));
vi.mock("@/app/profiles", () => ({ readSelectedProfile: async () => "jane-doe" }));
vi.mock("@/adapters/http/job-fetcher", () => ({
  createJobFetcher: () => ({
    fetchPosting: (url: string) => {
      app.asked.push(url);
      return new Promise<FetchedPosting>((resolve) => app.answers.set(url, resolve));
    },
  }),
}));
vi.mock("@/composition/llm", () => ({
  llmClient: () => {
    if (!app.modelHangs) throw new Error("No model in these tests.");
    // A model call that never returns, so the run stays running and the next one waits.
    return { model: "fake-model", contextTokens: 1_000_000, generate: () => new Promise(() => {}) };
  },
}));

const A = "https://jobs.example.com/1";
const B = "https://jobs.example.com/2";
const INDEED = "https://ie.indeed.com/viewjob?jk=1";
const SAVED = "2026-11-10-globex-ltd-senior-backend-engineer";

const listed = (...urls: string[]): ListedLink[] => urls.map((url, index) => ({ line: index + 1, text: url, url }));

async function send(links: ListedLink[]) {
  const response = await enqueueLinks(links);
  return { status: response.status, ...((await response.json()) as { runIds: string[]; skipped: unknown[]; problems: unknown[] }) };
}

let profileDir: string;

beforeEach(async () => {
  app.profilesDir = await mkdtemp(path.join(tmpdir(), "resume-links-"));
  profileDir = path.join(app.profilesDir, "jane-doe");
  await copyExampleProfile(profileDir, { applications: true });
  app.asked = [];
  app.answers = new Map();
  app.modelHangs = false;
  // A registry of its own for each test.
  delete (globalThis as { resumeRuns?: unknown }).resumeRuns;
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(app.profilesDir, { recursive: true, force: true });
});

/** The applications made since the test began: the folders named by a UUID, newest last by name. */
async function made(): Promise<string[]> {
  return (await readdir(path.join(profileDir, "applications"))).filter(isUuidApplicationId).sort();
}

/** An application's job.md, split into its fields and body. */
async function job(id: string) {
  const parsed = parseFrontmatter(await readFile(path.join(profileDir, "applications", id, "job.md"), "utf8"));
  if (!parsed.ok) throw new Error(parsed.problem);
  return parsed;
}

/** Gives a saved application of the example profile a link in its job.md. */
async function saveLink(id: string, url: string) {
  const file = path.join(profileDir, "applications", id, "job.md");
  await writeFile(file, patchFrontmatter(await readFile(file, "utf8"), { url }));
}

describe("enqueueLinks (F47)", () => {
  it("skips a link a saved application's job.md has, naming it, and queues the others", async () => {
    await saveLink(SAVED, A);

    const reply = await send(listed(A, B));

    expect(reply).toEqual({
      status: 202,
      runIds: [expect.any(String)],
      skipped: [{ line: 1, text: A, reason: `Skipped: it is already saved in application ${SAVED}.` }],
      problems: [],
    });
    await vi.waitFor(() => expect(app.asked).toEqual([B]));
    expect(runRegistry().list("jane-doe").map((run) => [run.runId, run.url])).toEqual([[reply.runIds[0], B]]);
  });

  it("skips a link already in the Runs list, and queues it again once its row failed", async () => {
    await send(listed(A));

    const again = await send(listed(A));
    expect(again).toEqual({ status: 202, runIds: [], skipped: [{ line: 1, text: A, reason: "Skipped: it is already in the list of resumes." }], problems: [] });

    await vi.waitFor(() => expect(app.answers.has(A)).toBe(true));
    app.answers.get(A)!({ ok: false, reason: "The page answered 403." });
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0].status).toBe("failed"));
    expect((await send(listed(A))).runIds).toHaveLength(1);
    await vi.waitFor(() => expect(app.asked).toEqual([A, A]));
  });

  it("lists an Indeed link as needing its text without fetching it", async () => {
    const reply = await send(listed(INDEED, A));

    expect(reply.runIds).toHaveLength(2);
    await vi.waitFor(() => expect(app.asked).toEqual([A]));
    expect(runRegistry().list("jane-doe").find((run) => run.url === INDEED)).toMatchObject({ status: "failed", fetchFailed: true, retryable: false });
  });

  it("names a saved job.md that isn't valid, and still queues the link", async () => {
    await mkdir(path.join(profileDir, "applications", "2026-11-12-initech-dev"));
    await writeFile(path.join(profileDir, "applications", "2026-11-12-initech-dev", "job.md"), "no frontmatter");

    const reply = await send(listed(A));

    expect(reply.runIds).toHaveLength(1);
    expect(reply.problems).toEqual([
      { file: "applications/2026-11-12-initech-dev/job.md", problems: ["missing YAML frontmatter: the file must start with a `---` line"] },
    ]);
  });
});

describe("pasteRun (F48)", () => {
  const POSTING = "Globex is hiring a Backend Engineer.";

  async function paste(runId: string, body: { posting?: string; url?: string }) {
    const response = await pasteRun(runId, body);
    return { status: response.status, body: (await response.json()) as { runId?: string; error?: string } };
  }

  it("moves the Indeed link's own run on with the pasted text: same ID, one row, and no request to Indeed", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const [runId] = (await send(listed(INDEED))).runIds;

    expect(await paste(runId, { posting: POSTING, url: INDEED })).toEqual({ status: 202, body: { runId } });

    // No model in these tests, so the run fails at once; the row is still the same one.
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0].status).toBe("failed"));
    expect(runRegistry().list("jane-doe")).toMatchObject([
      { runId, status: "failed", url: INDEED, fetchFailed: false, retryable: true, error: "No model in these tests." },
    ]);
    expect(app.asked).toEqual([]);
    expect(JSON.stringify(error.mock.calls)).not.toContain(POSTING);
  });

  it("writes the pasted text as the body of the application's job.md, keeping its frontmatter (F50)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const [runId] = (await send(listed(INDEED))).runIds;
    const [id] = await made();
    const file = path.join(profileDir, "applications", id, "job.md");
    await writeFile(file, patchFrontmatter(await readFile(file, "utf8"), { my_note: "keep me" }));

    await paste(runId, { posting: POSTING, url: INDEED });

    const pasted = await job(id);
    expect(pasted.data).toEqual({ url: INDEED, source: "Indeed", my_note: "keep me", fetched_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
    expect(pasted.body).toBe(`${POSTING}\n`);
    expect(await made()).toEqual([id]);
    expect(runRegistry().list("jane-doe")[0]).toMatchObject({ runId, applicationId: id });
  });

  it("names a job.md that isn't valid, and leaves it and the run as they are (Art. IV.6)", async () => {
    const [runId] = (await send(listed(INDEED))).runIds;
    const [id] = await made();
    await writeFile(path.join(profileDir, "applications", id, "job.md"), "no frontmatter");

    expect(await paste(runId, { posting: POSTING, url: INDEED })).toEqual({
      status: 409,
      body: { error: `applications/${id}/job.md has problems: missing YAML frontmatter: the file must start with a \`---\` line` },
    });
    expect(await readFile(path.join(profileDir, "applications", id, "job.md"), "utf8")).toBe("no frontmatter");
    expect(runRegistry().list("jane-doe")).toMatchObject([{ runId, status: "failed", fetchFailed: true }]);
  });

  it("refuses text without its link, an unknown run and a run that doesn't need its text", async () => {
    const [indeed, fetching] = (await send(listed(INDEED, A))).runIds;

    expect(await paste(indeed, { posting: POSTING })).toEqual({
      status: 400,
      body: { error: "Give the posting's link with its text: every posting keeps its link." },
    });
    expect(await paste("no-such-run", { posting: POSTING, url: A })).toEqual({ status: 404, body: { error: "Unknown run." } });
    expect(await paste(fetching, { posting: POSTING, url: A })).toEqual({
      status: 409,
      body: { error: "This run doesn't need the posting's text." },
    });
    expect(runRegistry().list("jane-doe").map((run) => [run.runId, run.status])).toEqual([
      [fetching, "fetching"],
      [indeed, "failed"],
    ]);
  });
});

describe("pasteApplication (F26)", () => {
  const POSTING = "Globex is hiring a Backend Engineer.";

  async function paste(id: string, body: { posting?: string; url?: string }) {
    const response = await pasteApplication(id, body);
    return { status: response.status, body: (await response.json()) as { runId?: string; error?: string } };
  }

  /** An Indeed application waiting for its text, after a restart: no run of it in memory. */
  async function afterRestart(): Promise<string> {
    await send(listed(INDEED));
    const [id] = await made();
    delete (globalThis as { resumeRuns?: unknown }).resumeRuns;
    return id;
  }

  it("writes the text into job.md, keeping its link, and starts the application again, with no request to Indeed", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await afterRestart();

    const answer = await paste(id, { posting: POSTING, url: INDEED });

    expect(answer.status).toBe(202);
    const pasted = await job(id);
    expect(pasted.data).toEqual({ url: INDEED, source: "Indeed", fetched_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
    expect(pasted.body).toBe(`${POSTING}\n`);
    // No model in these tests, so the run fails at once; it worked on the same application.
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0].status).toBe("failed"));
    expect(runRegistry().list("jane-doe")).toMatchObject([{ runId: answer.body.runId, kind: "retry", applicationId: id, fetchFailed: false }]);
    expect(await made()).toEqual([id]);
    expect(app.asked).toEqual([]);
    expect(JSON.stringify(error.mock.calls)).not.toContain(POSTING);
  });

  it("refuses text without its link, an unknown application, one with its text, an archived one and a busy one", async () => {
    const id = await afterRestart();
    const before = await readFile(path.join(profileDir, "applications", id, "job.md"), "utf8");

    expect(await paste(id, { posting: POSTING })).toEqual({ status: 400, body: { error: "Give the posting's link with its text: every posting keeps its link." } });
    expect(await paste("2026-11-12-initech-dev", { posting: POSTING, url: A })).toEqual({ status: 404, body: { error: "Unknown application." } });
    expect(await paste("../john-roe", { posting: POSTING, url: A })).toEqual({ status: 404, body: { error: "Unknown application." } });
    expect(await paste(SAVED, { posting: POSTING, url: A })).toEqual({ status: 409, body: { error: "This application doesn't need the posting's text." } });

    const file = path.join(profileDir, "applications", id, "job.md");
    await writeFile(file, patchFrontmatter(before, { archived_at: "2026-11-23T10:00:00.000Z" }));
    expect(await paste(id, { posting: POSTING, url: INDEED })).toEqual({ status: 409, body: { error: "This application is archived. Restore it first." } });
    await writeFile(file, before);

    // A run of it waits behind one that uses the model.
    app.modelHangs = true;
    runRegistry().enqueue("jane-doe", "retry", { start: { id: SAVED } });
    runRegistry().enqueue("jane-doe", "retry", { start: { id } });
    expect(await paste(id, { posting: POSTING, url: INDEED })).toEqual({ status: 409, body: { error: "This application has a run waiting or running." } });
    expect(await readFile(file, "utf8")).toBe(before);
  });

  it("names a job.md that isn't valid and leaves it as it is (Art. IV.6)", async () => {
    const id = await afterRestart();
    await writeFile(path.join(profileDir, "applications", id, "job.md"), "no frontmatter");

    expect(await paste(id, { posting: POSTING, url: INDEED })).toEqual({
      status: 409,
      body: { error: `applications/${id}/job.md has problems: missing YAML frontmatter: the file must start with a \`---\` line` },
    });
    expect(await readFile(path.join(profileDir, "applications", id, "job.md"), "utf8")).toBe("no frontmatter");
    expect(runRegistry().list("jane-doe")).toEqual([]);
  });
});

describe("application folders (F50)", () => {
  const fetched = (url: string, text = "Globex is hiring."): FetchedPosting => ({
    ok: true,
    text,
    url,
    details: { title: "Backend Engineer", company: "Globex" },
  });

  it("makes a link's folder and job.md when its fetch starts, never while it waits to fetch", async () => {
    const [first, second] = (await send(listed(A, B))).runIds;

    await vi.waitFor(() => expect(app.asked).toEqual([A]));
    const [id] = await made();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(await job(id)).toEqual({ ok: true, data: { url: A, source: "jobs.example.com" }, body: "" });
    expect(runRegistry().list("jane-doe").map((run) => [run.runId, run.applicationId])).toEqual([
      [first, id],
      [second, undefined],
    ]);

    // The text, the page's details and when it arrived are written once fetched, from the address it was read from.
    app.answers.get(A)!(fetched(`${A}?from=redirect`));
    await vi.waitFor(() => expect(app.asked).toEqual([A, B]));
    expect(await job(id)).toEqual({
      ok: true,
      data: {
        url: `${A}?from=redirect`,
        source: "jobs.example.com",
        title: "Backend Engineer",
        company: "Globex",
        fetched_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      },
      body: "Globex is hiring.\n",
    });
    expect(await made()).toHaveLength(2);
  });

  it("gives an Indeed link its folder as it is added, with no request to Indeed", async () => {
    const [runId] = (await send(listed(INDEED))).runIds;

    const [id] = await made();
    expect(await job(id)).toEqual({ ok: true, data: { url: INDEED, source: "Indeed" }, body: "" });
    expect(runRegistry().list("jane-doe")).toMatchObject([{ runId, applicationId: id, status: "failed", fetchFailed: true }]);
    expect(app.asked).toEqual([]);
  });

  it("deletes the folder made for a link when the X removes it while it is fetched, so nothing of it is left", async () => {
    const before = await readdir(path.join(profileDir, "applications"));
    const [runId] = (await send(listed(A))).runIds;
    await vi.waitFor(() => expect(app.asked).toEqual([A]));
    expect(await made()).toHaveLength(1);

    expect(runRegistry().remove("jane-doe", runId)).toBe("removed");
    // The fetcher gives up once its request is stopped.
    app.answers.get(A)!({ ok: false, reason: "The request was stopped." });

    await vi.waitFor(async () => expect(await made()).toEqual([]));
    expect(await readdir(path.join(profileDir, "applications"))).toEqual(before);
    expect(runRegistry().list("jane-doe")).toEqual([]);
  });

  it("keeps a failed fetch and a cancelled run in their folders after a restart", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await send(listed(A));
    await vi.waitFor(() => expect(app.answers.has(A)).toBe(true));
    app.answers.get(A)!({ ok: false, reason: "The page answered 403." });
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0].status).toBe("failed"));
    const [failed] = await made();
    // Pasted text waits behind a run whose model call never ends, and is cancelled while it waits.
    app.modelHangs = true;
    await enqueueRun("new", { start: { posting: "Umbrella is hiring.", url: "https://jobs.example.com/3" } });
    const before = await made();
    const reply = await enqueueRun("new", { start: { posting: "Initech is hiring.", url: B } });
    const { runId } = (await reply.json()) as { runId: string };
    expect(runRegistry().remove("jane-doe", runId)).toBe("cancelled");
    const cancelled = (await made()).find((id) => !before.includes(id))!;

    // A restart: the runs in memory are gone, the folders aren't (Art. IV.1).
    delete (globalThis as { resumeRuns?: unknown }).resumeRuns;
    expect(runRegistry().list("jane-doe")).toEqual([]);
    expect(await createFsProfileRepository(app.profilesDir).listApplications("jane-doe")).toEqual(expect.arrayContaining([failed, cancelled]));
    expect((await job(failed)).data).toEqual({ url: A, source: "jobs.example.com" });
    expect(await job(cancelled)).toMatchObject({ data: { url: B, source: "jobs.example.com" }, body: "Initech is hiring.\n" });
  });

  it("fetches a failed fetch's link again into the same folder when it is tried again", async () => {
    const [runId] = (await send(listed(A))).runIds;
    await vi.waitFor(() => expect(app.answers.has(A)).toBe(true));
    app.answers.get(A)!({ ok: false, reason: "The page answered 403." });
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0]).toMatchObject({ status: "failed", retryable: true }));
    const [id] = await made();

    const again = runRegistry().retry("jane-doe", runId);
    if (typeof again !== "object") throw new Error(again);
    await vi.waitFor(() => expect(app.asked).toEqual([A, A]));
    app.answers.get(A)!(fetched(A));

    await vi.waitFor(async () => expect((await job(id)).body).toBe("Globex is hiring.\n"));
    expect(await made()).toEqual([id]);
    expect(runRegistry().list("jane-doe").find((run) => run.runId === again.runId)).toMatchObject({ applicationId: id });
  });

  it("gives two postings of the same company and title two folders", async () => {
    await enqueueRun("new", { start: { posting: "Globex is hiring a Backend Engineer.", url: A } });
    await enqueueRun("new", { start: { posting: "Globex is hiring a Backend Engineer.", url: B } });

    expect(await made()).toHaveLength(2);
  });
});

describe("one application per link (F50)", () => {
  /** A link whose fetch failed, leaving its application without the posting's text. */
  async function failedFetch(url = A): Promise<{ runId: string; id: string }> {
    const before = await made();
    const [runId] = (await send(listed(url))).runIds;
    await vi.waitFor(() => expect(app.answers.has(url)).toBe(true));
    app.answers.get(url)!({ ok: false, reason: "The page answered 403." });
    await vi.waitFor(() => expect(runRegistry().list("jane-doe").find((run) => run.runId === runId)?.status).toBe("failed"));
    app.answers.delete(url);
    return { runId, id: (await made()).find((id) => !before.includes(id))! };
  }

  it("starts the same application again when its link is added after its fetch failed, making no second folder", async () => {
    const { runId, id } = await failedFetch();

    const reply = await send(listed(A));

    expect(reply).toEqual({ status: 202, runIds: [expect.any(String)], skipped: [], problems: [] });
    await vi.waitFor(() => expect(app.asked).toEqual([A, A]));
    expect(await made()).toEqual([id]);
    expect(runRegistry().list("jane-doe")).toMatchObject([
      { runId: reply.runIds[0], kind: "retry", status: "fetching", applicationId: id },
      // Started again already, so the failed row offers no second "Try again".
      { runId, status: "failed", applicationId: id, retryable: false },
    ]);
    app.answers.get(A)!({ ok: true, text: "Globex is hiring.", url: A, details: {} });
    await vi.waitFor(async () => expect((await job(id)).body).toBe("Globex is hiring.\n"));
  });

  it("takes an archived application out of the archived list as it starts it again", async () => {
    const { runId, id } = await failedFetch();
    expect(await (await archiveRun(runId)).status).toBe(204);
    expect((await job(id)).data).toHaveProperty("archived_at");

    const reply = await send(listed(A));

    expect(reply.runIds).toHaveLength(1);
    expect((await job(id)).data).toEqual({ url: A, source: "jobs.example.com" });
    // Its earlier run comes back too, as cancelled (F48).
    expect(runRegistry().list("jane-doe").map((run) => [run.runId === runId ? "earlier" : "again", run.status, run.applicationId])).toEqual([
      ["again", "fetching", id],
      ["earlier", "cancelled", id],
    ]);
  });

  it("continues a cancelled application that has its text from its first missing step, after a restart too", async () => {
    app.modelHangs = true;
    await enqueueRun("new", { start: { posting: "Umbrella is hiring.", url: "https://jobs.example.com/3" } });
    const before = await made();
    const { runId } = (await (await enqueueRun("new", { start: { posting: "Initech is hiring.", url: B } })).json()) as { runId: string };
    runRegistry().remove("jane-doe", runId);
    const id = (await made()).find((made) => !before.includes(made))!;
    // A restart: nothing is running and nothing starts by itself (Art. IV.1).
    delete (globalThis as { resumeRuns?: unknown }).resumeRuns;

    const reply = await send(listed(B));

    expect(reply.runIds).toHaveLength(1);
    expect(runRegistry().list("jane-doe")).toMatchObject([{ runId: reply.runIds[0], kind: "retry", status: "running", applicationId: id }]);
    expect(app.asked).toEqual([]);
    expect(await made()).toEqual(expect.arrayContaining([id]));
    expect(await made()).toHaveLength(before.length + 1);
  });

  it("lists an Indeed application waiting for its text again after a restart, without requesting Indeed", async () => {
    await send(listed(INDEED));
    const [id] = await made();
    delete (globalThis as { resumeRuns?: unknown }).resumeRuns;

    const reply = await send(listed(INDEED));

    expect(runRegistry().list("jane-doe")).toMatchObject([{ runId: reply.runIds[0], status: "failed", fetchFailed: true, applicationId: id, url: INDEED }]);
    expect(await made()).toEqual([id]);
    expect(app.asked).toEqual([]);
  });

  it("skips a link whose application finished, and one whose application has a run going", async () => {
    const finished = "9c0d4e2a-7b1f-4a3c-8e5d-6f2a1b0c9d8e";
    await createFsProfileRepository(app.profilesDir).createApplication("jane-doe", finished, {
      "job.md": `---\nurl: ${B}\nsource: jobs.example.com\n---\nInitech is hiring.\n`,
      "resume.md": "---\n---\n",
      "verification.md": "---\n---\n",
    });
    const { id } = await failedFetch();
    await send(listed(A));

    expect(await send(listed(A, B))).toEqual({
      status: 202,
      runIds: [],
      skipped: [
        { line: 1, text: A, reason: "Skipped: it is already in the list of resumes." },
        { line: 2, text: B, reason: `Skipped: it is already saved in application ${finished}.` },
      ],
      problems: [],
    });
    expect(await made()).toEqual([id, finished].sort());
  });

  it("fetches the link again when \"Try again\" is pressed on the page of an application whose text never arrived", async () => {
    const { id } = await failedFetch();
    delete (globalThis as { resumeRuns?: unknown }).resumeRuns;

    const reply = await retryApplication(id);

    expect(reply.status).toBe(202);
    const { runId } = (await reply.json()) as { runId: string };
    await vi.waitFor(() => expect(app.asked).toEqual([A, A]));
    expect(runRegistry().list("jane-doe")).toMatchObject([{ runId, kind: "retry", status: "fetching", applicationId: id }]);
  });
});

describe("enqueuePasted, the home page's box (F55)", () => {
  const POSTING = "Globex is hiring a Backend Engineer.";

  async function paste(url: string, posting = POSTING) {
    const response = await enqueuePasted({ posting, url });
    return { status: response.status, body: (await response.json()) as { runId?: string; error?: string } };
  }

  it("makes a new application from the text and its link", async () => {
    app.modelHangs = true;
    const before = await made();

    const answer = await paste(A);

    expect(answer.status).toBe(202);
    const [id] = (await made()).filter((made) => !before.includes(made));
    expect((await job(id)).body).toBe(`${POSTING}\n`);
    expect((await job(id)).data).toMatchObject({ url: A });
    expect(runRegistry().list("jane-doe")).toMatchObject([{ runId: answer.body.runId, kind: "new", applicationId: id }]);
    expect(app.asked).toEqual([]);
  });

  it("puts the text into the application whose fetch failed, and starts it again, with no second folder (decision 14)", async () => {
    const [runId] = (await send(listed(A))).runIds;
    await vi.waitFor(() => expect(app.answers.has(A)).toBe(true));
    app.answers.get(A)!({ ok: false, reason: "The page answered 403." });
    await vi.waitFor(() => expect(runRegistry().list("jane-doe").find((run) => run.runId === runId)?.status).toBe("failed"));
    const [id] = await made();
    app.modelHangs = true;

    const answer = await paste(A);

    expect(answer.status).toBe(202);
    expect(await made()).toEqual([id]);
    expect((await job(id)).body).toBe(`${POSTING}\n`);
    expect(runRegistry().list("jane-doe")[0]).toMatchObject({ runId: answer.body.runId, kind: "retry", applicationId: id });
    expect(app.asked).toEqual([A]);
  });

  it("refuses a link whose cancelled application already has its text, leaving its job.md as it is", async () => {
    app.modelHangs = true;
    await enqueueRun("new", { start: { posting: "Umbrella is hiring.", url: "https://jobs.example.com/3" } });
    const { runId } = (await (await enqueueRun("new", { start: { posting: "Initech is hiring.", url: B } })).json()) as { runId: string };
    runRegistry().remove("jane-doe", runId);
    const id = runRegistry().list("jane-doe").find((run) => run.runId === runId)!.applicationId!;
    const before = await readFile(path.join(profileDir, "applications", id, "job.md"), "utf8");

    expect(await paste(B)).toEqual({ status: 409, body: { error: "This application already has its posting's text. Open it and press “Try again”." } });
    expect(await readFile(path.join(profileDir, "applications", id, "job.md"), "utf8")).toBe(before);
  });

  it("refuses a link that is in the list, and one whose application finished, saying why", async () => {
    app.modelHangs = true;
    await paste(A);
    expect(await paste(A)).toEqual({ status: 409, body: { error: "Nothing was added: it is already in the list of resumes." } });

    await saveLink(SAVED, B);
    expect(await paste(B)).toEqual({ status: 409, body: { error: `Nothing was added: it is already saved in application ${SAVED}.` } });
  });
});

describe("pasting with a profile that has problems (F47, F57)", () => {
  beforeEach(async () => {
    await writeFile(path.join(profileDir, "personal.md"), "No frontmatter here.\n");
  });

  it("answers the profile's problems before looking at the body, for a run and for an application", async () => {
    for (const response of [await pasteRun("no-such-run", { posting: "Some text." }), await pasteApplication(SAVED, {})]) {
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Fix the profile's problems first." });
    }
  });
});

describe("The Verification card's button (F68)", () => {
  const file = () => path.join(profileDir, "applications", SAVED, "verification.md");

  it('queues "Fix and verify again" while failures are open, and "Verify again" once none is', async () => {
    app.modelHangs = true;
    const fix = await verifyAgain(SAVED);
    expect(fix.status).toBe(202);
    const fixRun = (await fix.json()) as { runId: string };

    const source = await readFile(file(), "utf8");
    const parsed = parseFrontmatter(source);
    if (!parsed.ok) throw new Error(parsed.problem);
    const failures = (parsed.data.failures as object[]).map((failure) => ({ ...failure, dismissed: true }));
    await writeFile(file(), patchFrontmatter(source, { failures }));
    const verify = (await (await verifyAgain(SAVED)).json()) as { runId: string };

    const kinds = Object.fromEntries(runRegistry().list("jane-doe").map((run) => [run.runId, run.kind]));
    expect(kinds[fixRun.runId]).toBe("fix");
    expect(kinds[verify.runId]).toBe("verify");
  });

  it("refuses an unknown application", async () => {
    expect((await verifyAgain("not-an-id")).status).toBe(404);
  });
});

describe("Regenerate (F64)", () => {
  const UNFINISHED = "2026-11-10-globex-corporation-senior-backend-engineer";
  const folder = (...parts: string[]) => path.join(profileDir, "applications", SAVED, ...parts);
  const files = async (...parts: string[]) => (await readdir(folder(...parts))).sort();
  const regenerate = async (id: string) => {
    const response = await regenerateApplication(id);
    return { status: response.status, body: (await response.json()) as { runId?: string; error?: string } };
  };

  // The saved example predates links in job.md (F50); the pipeline reads a job.md with its link.
  beforeEach(async () => {
    const source = await readFile(folder("job.md"), "utf8");
    await writeFile(folder("job.md"), patchFrontmatter(source, { url: "https://jobs.example.com/globex", source: "jobs.example.com" }));
  });

  it("keeps the analysis, and archives nothing while the model writes the new resume (F79)", async () => {
    app.modelHangs = true;

    const { status, body } = await regenerate(SAVED);

    expect(status).toBe(202);
    await vi.waitFor(() =>
      expect(runRegistry().list("jane-doe")[0]).toMatchObject({ runId: body.runId, kind: "regenerate", status: "running", applicationId: SAVED }),
    );
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0].steps.map((step) => step.step)).toContain("tailor"));
    // The analysis is kept, not analysed again, and nothing moves until the model has answered.
    expect(runRegistry().list("jane-doe")[0].steps).toMatchObject([
      { step: "analyse", status: "done" },
      { step: "save", status: "done" },
      { step: "tailor", status: "running" },
    ]);
    expect(await files()).toEqual(["analysis.md", "job.md", "resume.md", "verification.md"]);
  });

  it("archives nothing while it waits, and cancelling it then leaves the resume as it was", async () => {
    app.modelHangs = true;
    // A run whose model call never ends keeps the queue busy.
    await enqueueRun("new", { start: { posting: "Umbrella is hiring.", url: "https://jobs.example.com/3" } });

    const { body } = await regenerate(SAVED);

    expect((await readHome("jane-doe")).list.find((card) => card.key === SAVED)).toMatchObject({ state: "waiting", label: "Regenerate", actions: ["cancel", "view-pdf"] });
    expect(await regenerate(SAVED)).toEqual({ status: 409, body: { error: "This application has a run waiting or running." } });
    expect(runRegistry().remove("jane-doe", body.runId!)).toBe("cancelled");
    expect(await files()).toEqual(["analysis.md", "job.md", "resume.md", "verification.md"]);
  });

  it("leaves the resume as it was when it fails before the model answers (F79)", async () => {
    // No model: the run fails before it writes anything.
    await regenerate(SAVED);
    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0]).toMatchObject({ status: "failed" }));

    expect(await files()).toEqual(["analysis.md", "job.md", "resume.md", "verification.md"]);
    expect((await readHome("jane-doe")).list.find((card) => card.key === SAVED)).toMatchObject({ state: "draft", actions: ["view-pdf", "regenerate"] });
  });

  it("refuses a resume that isn't done, and an unknown application", async () => {
    expect(await regenerate(UNFINISHED)).toEqual({ status: 409, body: { error: "This resume isn't done yet." } });
    expect(await regenerate("3f2b8c1e-5a7d-4c9e-9b1a-2d6e8f0c4a73")).toEqual({ status: 404, body: { error: "Unknown application." } });
    expect(runRegistry().list("jane-doe")).toEqual([]);
  });

  it("refuses an application one of whose files has problems", async () => {
    await writeFile(folder("verification.md"), "no frontmatter");

    expect(await regenerate(SAVED)).toEqual({ status: 409, body: { error: "Fix this application's files first." } });
  });
});

describe("Redo a step (F79)", () => {
  const UNFINISHED = "2026-11-10-globex-corporation-senior-backend-engineer";
  const folder = (...parts: string[]) => path.join(profileDir, "applications", SAVED, ...parts);
  const files = async () => (await readdir(folder())).sort();
  const redo = async (id: string, body: unknown) => {
    const response = await redoApplication(id, body);
    return { status: response.status, body: (await response.json()) as { runId?: string; error?: string } };
  };
  const card = async (id: string) => (await readHome("jane-doe")).list.find((c) => c.key === id);

  // The saved example predates links in job.md (F50); the pipeline reads a job.md with its link.
  beforeEach(async () => {
    const source = await readFile(folder("job.md"), "utf8");
    await writeFile(folder("job.md"), patchFrontmatter(source, { url: "https://jobs.example.com/globex", source: "jobs.example.com" }));
  });

  it("queues each redo as a run of its own kind, labelled on the resume's card, and changes nothing while it waits", async () => {
    app.modelHangs = true;
    // A run whose model call never ends keeps the queue busy, so each redo waits its turn.
    await enqueueRun("new", { start: { posting: "Umbrella is hiring.", url: "https://jobs.example.com/3" } });
    const cases = [
      [{ step: "analysis", after: false }, "redo-analysis", "Redo the analysis"],
      [{ step: "analysis", after: true }, "restart-analysis", "Restart from the analysis"],
      [{ step: "resume", after: false }, "redo-resume", "Redo the resume"],
      [{ step: "resume", after: true }, "regenerate", "Regenerate"],
      [{ step: "review", after: false }, "redo-review", "Redo the review"],
      [{ step: "review", after: true }, "restart-review", "Restart from the review"],
      [{ step: "fix", after: false }, "redo-fix", "Redo the fix"],
      [{ step: "fix", after: true }, "restart-fix", "Restart from the fix"],
    ] as const;

    for (const [body, kind, label] of cases) {
      const queued = await redo(SAVED, body);
      expect(queued.status).toBe(202);
      expect(runRegistry().list("jane-doe").find((run) => run.runId === queued.body.runId)).toMatchObject({ kind, status: "queued", applicationId: SAVED });
      expect(await card(SAVED)).toMatchObject({ state: "waiting", label });
      // One run of the application at a time.
      expect(await redo(SAVED, { step: "review", after: true })).toEqual({ status: 409, body: { error: "This application has a run waiting or running." } });
      expect(runRegistry().remove("jane-doe", queued.body.runId!)).toBe("cancelled");
    }
    expect(await files()).toEqual(["analysis.md", "job.md", "resume.md", "verification.md"]);
  });

  it("archives nothing while the model redoes the analysis", async () => {
    app.modelHangs = true;

    await redo(SAVED, { step: "analysis", after: false });

    await vi.waitFor(() => expect(runRegistry().list("jane-doe")[0].steps).toMatchObject([{ step: "analyse", status: "running" }]));
    expect(await files()).toEqual(["analysis.md", "job.md", "resume.md", "verification.md"]);
  });

  it("refuses a body that names no step, and an unknown application", async () => {
    for (const body of [null, {}, { step: "keywords", after: true }, { step: "analysis" }, { step: "analysis", after: "yes" }]) {
      expect(await redo(SAVED, body)).toEqual({ status: 400, body: { error: "Name the step to redo." } });
    }
    expect(await redo("3f2b8c1e-5a7d-4c9e-9b1a-2d6e8f0c4a73", { step: "analysis", after: false })).toEqual({ status: 404, body: { error: "Unknown application." } });
    expect(runRegistry().list("jane-doe")).toEqual([]);
  });

  it("refuses a step its application's files can't redo", async () => {
    // The unfinished application has a resume, and no verification to fix.
    expect(await redo(UNFINISHED, { step: "fix", after: false })).toEqual({ status: 409, body: { error: "Verification has no open problems to fix." } });
    await rm(path.join(profileDir, "applications", UNFINISHED, "resume.md"));
    expect(await redo(UNFINISHED, { step: "review", after: false })).toEqual({ status: 409, body: { error: "This application has no resume yet." } });
    // With every failure dismissed, the fix has nothing to do.
    const source = await readFile(folder("verification.md"), "utf8");
    const parsed = parseFrontmatter(source);
    if (!parsed.ok) throw new Error(parsed.problem);
    const failures = (parsed.data.failures as object[]).map((failure) => ({ ...failure, dismissed: true }));
    await writeFile(folder("verification.md"), patchFrontmatter(source, { failures }));
    expect(await redo(SAVED, { step: "fix", after: true })).toEqual({ status: 409, body: { error: "Verification has no open problems to fix." } });
    expect(runRegistry().list("jane-doe")).toEqual([]);
  });

  it("refuses an application one of whose files has problems", async () => {
    await writeFile(folder("analysis.md"), "no frontmatter");

    expect(await redo(SAVED, { step: "review", after: false })).toEqual({ status: 409, body: { error: "Fix this application's files first." } });
  });
});
