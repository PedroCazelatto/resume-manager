import { describe, expect, it } from "vitest";
import type { ApplicationSummary } from "./summary";
import { resumeList, type HomeRun, type ResumeCard } from "./resume-list";

// Fictional applications and runs (Art. III.5). The IDs stand for application folders' UUIDs.

const app = (id: string, fields: Partial<ApplicationSummary> = {}): ApplicationSummary => ({
  id,
  hasText: true,
  indeed: false,
  finished: false,
  problems: [],
  ...fields,
});
const finishedApp = (id: string, fields: Partial<ApplicationSummary> = {}) =>
  app(id, { finished: true, resumeStatus: "ready", ...fields });

const run = (runId: string, fields: Partial<HomeRun> = {}): HomeRun => ({
  runId,
  kind: "new",
  status: "queued",
  steps: [],
  warnings: {},
  retryable: false,
  fetchFailed: false,
  stop: null,
  ...fields,
});
const fetching = (runId: string, fields: Partial<HomeRun> = {}) => run(runId, { status: "fetching", stop: "remove", ...fields });
const waiting = (runId: string, fields: Partial<HomeRun> = {}) => run(runId, { status: "queued", stop: "cancel", ...fields });

const keys = (cards: readonly ResumeCard[]) => cards.map((card) => card.key);
const card = (cards: readonly ResumeCard[], key: string) => cards.find((c) => c.key === key)!;
const INDEED = "https://ie.indeed.com/viewjob?jk=1";
const PROBLEM = (id: string, file: string) => ({ file: `applications/${id}/${file}`, problems: ["must be text"] });

describe("resumeList (F55)", () => {
  it("makes a card of a finished application, with View PDF as its main action and Regenerate (F64)", () => {
    const [ready] = resumeList(
      [finishedApp("a", { title: "Backend Engineer", company: "Globex", source: "LinkedIn", url: "https://globex.example/jobs/1", date: "2026-11-21T10:00:00Z" })],
      [],
    );

    expect(ready).toEqual({
      key: "a",
      applicationId: "a",
      title: "Backend Engineer",
      company: "Globex",
      url: "https://globex.example/jobs/1",
      date: "2026-11-21T10:00:00Z",
      state: "ready",
      tone: "green",
      active: false,
      steps: [],
      warnings: {},
      actions: ["view-pdf", "regenerate"],
      main: "view-pdf",
    });
  });

  it("shows a draft in blue, waiting for the user, with View PDF as its main action whatever verification found (Art. VI.7, F66)", () => {
    // A draft has open failures, or a model review that hasn't covered its current content.
    const [draft] = resumeList([finishedApp("a", { resumeStatus: "draft" })], []);

    expect(draft).toMatchObject({ state: "draft", tone: "blue", actions: ["view-pdf", "regenerate"], main: "view-pdf" });
  });

  it("offers Regenerate only on a done resume none of whose runs waits or works (F64)", () => {
    const [waiting] = resumeList([finishedApp("a")], [run("r1", { applicationId: "a", kind: "regenerate", status: "queued", stop: "cancel" })]);
    expect(waiting).toMatchObject({ state: "waiting", label: "Regenerate", actions: ["cancel", "view-pdf"], main: "cancel" });

    const [running] = resumeList([finishedApp("a")], [run("r1", { applicationId: "a", kind: "verify", status: "running", stop: "cancel" })]);
    expect(running.actions).toEqual(["view-pdf"]);
    expect(running.label).toBe("Verify again");

    // The run of the Verification card's button is named as the button (F68).
    const [fixing] = resumeList([finishedApp("a")], [run("r1", { applicationId: "a", kind: "fix", status: "running", stop: "cancel" })]);
    expect(fixing.label).toBe("Fix and verify again");

    // Failed after archiving its files: no longer done, so tried again.
    const [failed] = resumeList([app("a")], [run("r1", { applicationId: "a", kind: "regenerate", status: "failed" })]);
    expect(failed).toMatchObject({ state: "failed", label: "Regenerate", actions: ["try-again"] });
  });

  it("labels the run of each redo by its button and step (F79)", () => {
    const labels = (["redo-analysis", "restart-analysis", "redo-resume", "redo-review", "restart-review", "redo-fix", "restart-fix"] as const).map(
      (kind) => resumeList([finishedApp("a")], [run("r1", { applicationId: "a", kind, status: "queued", stop: "cancel" })])[0].label,
    );
    expect(labels).toEqual([
      "Redo the analysis",
      "Restart from the analysis",
      "Redo the resume",
      "Redo the review",
      "Restart from the review",
      "Redo the fix",
      "Restart from the fix",
    ]);
    expect(resumeList([], [run("r1", { kind: "new", status: "queued", stop: "cancel" })])[0].label).toBeUndefined();
  });

  it("offers nothing on an application with an invalid file, whose page names it (Art. IV.6)", () => {
    const [broken] = resumeList([finishedApp("a", { problems: [PROBLEM("a", "verification.md")] })], []);

    expect(broken).toMatchObject({ state: "has problems", tone: "red", actions: [], main: null });
  });

  it("never offers Open, Archive, Restore or Delete, and ignores archived_at (F56)", () => {
    const cards = resumeList(
      [finishedApp("finished", { archivedAt: "2026-11-22T11:00:00Z" }), app("cancelled", { archivedAt: "2026-11-22T12:00:00Z" })],
      [],
    );

    expect(card(cards, "finished")).toMatchObject({ state: "ready", actions: ["view-pdf", "regenerate"] });
    expect(card(cards, "cancelled")).toMatchObject({ state: "cancelled", tone: "neutral", actions: ["try-again"], main: "try-again" });
    for (const c of cards) expect(c.actions.every((action) => ["remove", "cancel", "try-again", "paste", "view-pdf", "regenerate"].includes(action))).toBe(true);
  });

  describe("runs in memory", () => {
    it("shows a link waiting to fetch, then being fetched, with Remove link", () => {
      const cards = resumeList([], [fetching("r1", { url: "https://acme.example/jobs/1" })]);
      expect(cards).toEqual([
        expect.objectContaining({ key: "r1", runId: "r1", url: "https://acme.example/jobs/1", state: "waiting to fetch", tone: "sky", active: true, actions: ["remove"], main: "remove" }),
      ]);
      expect(cards[0].applicationId).toBeUndefined();

      const [started] = resumeList([], [fetching("r1", { steps: [{ step: "fetch", status: "running" }] })]);
      expect(started).toMatchObject({ state: "fetching the posting", tone: "green", actions: ["remove"], steps: [{ step: "fetch", status: "running" }] });
    });

    it("shows a waiting run with Cancel and its kind's label", () => {
      const [card] = resumeList([app("a")], [waiting("r1", { applicationId: "a", kind: "retry" })]);

      expect(card).toMatchObject({ key: "a", runId: "r1", label: "Try again", state: "waiting", tone: "sky", active: true, actions: ["cancel"], main: "cancel" });
    });

    it("shows the running run in green, cancelled with the X of its progress rather than an action", () => {
      const [card] = resumeList([app("a")], [run("r1", { applicationId: "a", status: "running", stop: "cancel", steps: [{ step: "tailor", status: "running" }] })]);

      expect(card).toMatchObject({ state: "running", tone: "green", active: true, actions: [], main: null, steps: [{ step: "tailor", status: "running" }] });
    });

    it("keeps a failed generation's steps, warnings and error, with Try again (decision 5)", () => {
      const steps = [
        { step: "analyse" as const, status: "done" as const },
        { step: "tailor" as const, status: "running" as const },
      ];
      const [card] = resumeList(
        [app("a")],
        [run("r1", { applicationId: "a", status: "failed", steps, warnings: { tailor: "This step's prompt is long." }, error: "The model stopped." })],
      );

      expect(card).toMatchObject({ state: "failed", tone: "red", active: false, steps, warnings: { tailor: "This step's prompt is long." }, error: "The model stopped.", actions: ["try-again"], main: "try-again" });
    });

    it("asks for the posting's text after a failed fetch, sent to the run, with no Try again while fetching is off (F61)", () => {
      const [card] = resumeList([app("a", { hasText: false })], [run("r1", { applicationId: "a", status: "failed", fetchFailed: true })]);

      expect(card).toMatchObject({ state: "needs the posting's text", tone: "blue", actions: ["paste"], main: "paste", pasteTo: "run" });
    });

    it("never tries an Indeed link again: Cancel while it waits for its text, then Paste the text (F47, F26)", () => {
      const needing = resumeList([app("a", { hasText: false, indeed: true, url: INDEED })], [run("r1", { applicationId: "a", url: INDEED, status: "failed", fetchFailed: true, stop: "cancel" })]);
      expect(needing[0]).toMatchObject({ state: "needs the posting's text", actions: ["cancel", "paste"], main: "cancel" });

      const cancelled = resumeList([app("a", { hasText: false, indeed: true, url: INDEED })], [run("r1", { applicationId: "a", url: INDEED, status: "cancelled", fetchFailed: true })]);
      expect(cancelled[0]).toMatchObject({ state: "cancelled", actions: ["paste"], main: "paste", pasteTo: "run" });
    });

    it("lists an unfinished application with no run in memory as cancelled, its text pasted on the application, Try again only with its text (F61)", () => {
      const cards = resumeList([app("with-text"), app("without-text", { hasText: false })], []);

      expect(card(cards, "with-text")).toMatchObject({ state: "cancelled", actions: ["try-again"], main: "try-again" });
      expect(card(cards, "without-text")).toMatchObject({ state: "cancelled", actions: ["paste"], main: "paste", pasteTo: "application" });
      expect(card(cards, "without-text").runId).toBeUndefined();
    });

    it("offers a run without an application whose fetch failed only Paste the text, even when it could be tried again (F61)", () => {
      const [card] = resumeList([], [run("r1", { status: "failed", fetchFailed: true, retryable: true })]);

      expect(card).toMatchObject({ state: "needs the posting's text", actions: ["paste"], main: "paste", pasteTo: "run" });
    });

    it("carries its run's step times, which its total is counted from (F59)", () => {
      const steps = [
        { step: "analyse" as const, status: "done" as const, startedAt: 1_000, endedAt: 49_000 },
        { step: "tailor" as const, status: "running" as const, startedAt: 49_000 },
      ];
      const [card] = resumeList([app("a")], [run("r1", { applicationId: "a", status: "running", steps })]);

      expect(card.steps).toEqual(steps);
    });

    it("tries a run without an application again only when the run allows it", () => {
      const cards = resumeList([], [run("r1", { status: "failed", retryable: true }), run("r2", { status: "failed" })]);

      expect(card(cards, "r1")).toMatchObject({ state: "failed", actions: ["try-again"] });
      expect(card(cards, "r2")).toMatchObject({ state: "failed", actions: [], main: null });
    });

    it("shows an application's latest run, and a finished one's Verify again while it runs, keeping View PDF", () => {
      const cards = resumeList(
        [finishedApp("a")],
        [run("r2", { applicationId: "a", kind: "verify", status: "running", stop: "cancel" }), run("r1", { applicationId: "a", status: "done" })],
      );

      expect(cards).toEqual([expect.objectContaining({ key: "a", runId: "r2", label: "Verify again", state: "running", active: true, actions: ["view-pdf"] })]);
      // Once it ended, the done resume can be regenerated again.
      expect(resumeList([finishedApp("a")], [run("r2", { applicationId: "a", kind: "verify", status: "done" })])[0].actions).toEqual(["view-pdf", "regenerate"]);
    });
  });

  describe("order", () => {
    it("groups the cards by state: running, waiting, needs the text, failed, has problems, draft, ready, cancelled (F73)", () => {
      // Older first in the input, so that only the state can put them in this order.
      const date = (day: number) => `2026-11-${String(day).padStart(2, "0")}T10:00:00Z`;
      const cards = resumeList(
        [
          app("cancelled", { date: date(1) }),
          finishedApp("ready", { date: date(2) }),
          finishedApp("draft", { resumeStatus: "draft", date: date(3) }),
          finishedApp("has-problems", { problems: [PROBLEM("has-problems", "resume.md")], date: date(4) }),
          app("failed", { date: date(5) }),
          app("needs-text", { hasText: false }),
          app("waiting", { date: date(7) }),
          app("running", { date: date(8) }),
        ],
        [
          run("r-running", { applicationId: "running", status: "running", stop: "cancel" }),
          waiting("r-waiting", { applicationId: "waiting" }),
          run("r-needs-text", { applicationId: "needs-text", status: "failed", fetchFailed: true }),
          run("r-failed", { applicationId: "failed", status: "failed" }),
        ],
      );

      expect(cards.map((c) => c.state)).toEqual(["running", "waiting", "needs the posting's text", "failed", "has problems", "draft", "ready", "cancelled"]);
      expect(keys(cards)).toEqual(["running", "waiting", "needs-text", "failed", "has-problems", "draft", "ready", "cancelled"]);
    });

    it("puts fetching the posting with running, and waiting to fetch with waiting (F73)", () => {
      const cards = resumeList(
        [app("cancelled"), app("waiting", { date: "2026-11-21T10:00:00Z" })],
        [waiting("r-waiting", { applicationId: "waiting" }), fetching("r-queued"), fetching("r-fetching", { steps: [{ step: "fetch", status: "running" }] })],
      );

      expect(cards.map((c) => [c.key, c.state])).toEqual([
        ["r-fetching", "fetching the posting"],
        ["r-queued", "waiting to fetch"],
        ["waiting", "waiting"],
        ["cancelled", "cancelled"],
      ]);
    });

    it("orders two drafts newest first", () => {
      const cards = resumeList(
        [finishedApp("old", { resumeStatus: "draft", date: "2026-11-10T10:00:00Z" }), finishedApp("new", { resumeStatus: "draft", date: "2026-11-21T10:00:00Z" })],
        [],
      );

      expect(keys(cards)).toEqual(["new", "old"]);
    });

    it("keeps today's order within a state: a waiting run without a date before one with a date", () => {
      const cards = resumeList(
        [app("dated", { date: "2026-11-21T10:00:00Z" })],
        [waiting("r-dated", { applicationId: "dated" }), waiting("r-undated")],
      );

      expect(keys(cards)).toEqual(["r-undated", "dated"]);
    });

    it("within a state, puts undated cards first, the fetch queue newest added first, then the dated ones newest first", () => {
      const cards = resumeList(
        [
          finishedApp("old", { date: "2026-11-10T10:00:00Z" }),
          finishedApp("new", { date: "2026-11-21T10:00:00Z" }),
          finishedApp("undated"),
          app("after-restart-b"),
          app("after-restart-a"),
        ],
        [fetching("r-first"), fetching("r-second")],
      );

      expect(keys(cards)).toEqual(["r-second", "r-first", "undated", "new", "old", "after-restart-a", "after-restart-b"]);
    });

    it("orders cards with the same date by key", () => {
      const date = "2026-11-21T10:00:00Z";
      expect(keys(resumeList([finishedApp("b", { date }), finishedApp("a", { date })], []))).toEqual(["a", "b"]);
    });
  });
});
