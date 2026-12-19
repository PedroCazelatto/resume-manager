import { describe, expect, it } from "vitest";
import { readRedo, redoFiles, redoKind, redoOf, redoRefusal, REDO_STEPS, resumeCardSteps, type Redo } from "./redo";

const ALL: Redo[] = REDO_STEPS.flatMap((step) => [
  { step, after: false },
  { step, after: true },
]);

describe("redo kinds (F79)", () => {
  it("names each redo's run, the resume's restart being Regenerate", () => {
    expect(ALL.map(redoKind)).toEqual([
      "redo-analysis",
      "restart-analysis",
      "redo-resume",
      "regenerate",
      "redo-review",
      "restart-review",
      "redo-fix",
      "restart-fix",
    ]);
  });

  it("reads each kind back as its redo, and no other kind as one", () => {
    for (const redo of ALL) expect(redoOf(redoKind(redo))).toEqual(redo);
    for (const kind of ["new", "retry", "verify", "fix", "skill"]) expect(redoOf(kind)).toBeNull();
  });
});

describe("redoFiles (F79)", () => {
  it("archives only what each redo replaces", () => {
    expect(redoFiles({ step: "analysis", after: false })).toEqual(["analysis.md"]);
    expect(redoFiles({ step: "analysis", after: true })).toEqual(["analysis.md", "resume.md", "verification.md"]);
    expect(redoFiles({ step: "resume", after: false })).toEqual(["resume.md", "verification.md"]);
    expect(redoFiles({ step: "resume", after: true })).toEqual(["resume.md", "verification.md"]);
    expect(redoFiles({ step: "review", after: false })).toEqual(["verification.md"]);
    expect(redoFiles({ step: "review", after: true })).toEqual(["verification.md"]);
    expect(redoFiles({ step: "fix", after: false })).toEqual(["resume.md", "verification.md"]);
    expect(redoFiles({ step: "fix", after: true })).toEqual(["resume.md", "verification.md"]);
  });
});

describe("readRedo (F79)", () => {
  it("reads a step and whether the steps after it follow", () => {
    expect(readRedo({ step: "review", after: true })).toEqual({ step: "review", after: true });
    expect(readRedo({ step: "analysis", after: false, extra: 1 })).toEqual({ step: "analysis", after: false });
  });

  it("reads nothing from a body that names no step", () => {
    for (const body of [null, "analysis", [], {}, { step: "check", after: true }, { step: "fix" }, { step: "fix", after: "true" }]) {
      expect(readRedo(body)).toBeNull();
    }
  });
});

describe("redoRefusal (F79)", () => {
  const full = { analysis: true, resume: true, openFailures: 1 };

  it("allows every redo on a done application with a failure open", () => {
    for (const redo of ALL) expect(redoRefusal(redo, full)).toBeNull();
  });

  it("needs the analysis for the analysis and the resume, the resume for the review and the fix, and an open failure for the fix", () => {
    expect(redoRefusal({ step: "analysis", after: true }, { ...full, analysis: false })).toBe("This application has no analysis yet.");
    expect(redoRefusal({ step: "resume", after: false }, { ...full, analysis: false })).toBe(
      "This application has no analysis to write the resume from.",
    );
    expect(redoRefusal({ step: "review", after: false }, { ...full, resume: false })).toBe("This application has no resume yet.");
    expect(redoRefusal({ step: "fix", after: true }, { ...full, openFailures: 0 })).toBe("Verification has no open problems to fix.");
    expect(redoRefusal({ step: "review", after: true }, { ...full, openFailures: 0 })).toBeNull();
    expect(redoRefusal({ step: "analysis", after: false }, { analysis: true, resume: false, openFailures: 0 })).toBeNull();
  });
});

describe("resumeCardSteps (F79)", () => {
  it("marks the resume written and nothing else before it is verified, offering no fix", () => {
    expect(resumeCardSteps(null)).toEqual([
      { row: "tailor", done: true, redo: "resume", offered: true },
      { row: "check", done: false, redo: null, offered: false },
      { row: "review", done: false, redo: "review", offered: true },
      { row: "fix", done: false, redo: "fix", offered: false },
    ]);
  });

  it("marks the checks once verified, the review while current, the fix once it changed something, and offers the fix while a failure is open", () => {
    expect(resumeCardSteps({ reviewCurrent: true, fixes: 2, openFailures: 1 }).map(({ row, done, offered }) => ({ row, done, offered }))).toEqual([
      { row: "tailor", done: true, offered: true },
      { row: "check", done: true, offered: false },
      { row: "review", done: true, offered: true },
      { row: "fix", done: true, offered: true },
    ]);
    expect(resumeCardSteps({ reviewCurrent: false, fixes: 0, openFailures: 0 }).map(({ done, offered }) => [done, offered])).toEqual([
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ]);
  });
});
