import { describe, expect, it } from "vitest";
import type { Failure } from "../verification/schema";
import { applyFixes, citedFiles, currentValue, fixTargets, textAt, type FixAnswer } from "./fix";
import { resumeFixture } from "./fixture.testing";
import type { ResumeFile } from "./schema";

// Fictional resume content (Art. III.5).

const ACME = "experience/2023-01-acme-senior-developer.md";

function resume(): ResumeFile {
  const content = resumeFixture();
  content.experience[0].bullets = ["Led a team of 8.", "Cut p95 API latency from 800 ms to 120 ms.", "Ran the on-call rota."];
  content.skills = [
    { category: "Languages", items: ["TypeScript", "Python"] },
    { category: "Platforms", items: ["Kubernetes"] },
  ];
  content.extras.availability = [{ title: "Available any time", bullets: ["Can start immediately"], sources: ["extras/availability.md"] }];
  return {
    ...content,
    generated_at: "2026-11-10T10:05:00.000Z",
    model: "fake-model",
    template: "ireland",
    language: "en",
    status: "draft",
    inferences: [{ skill: "Kubernetes", sources: [ACME], reason: "EKS is managed Kubernetes.", status: "pending" }],
  };
}

const failure = (where: string, fields: Partial<Failure> = {}): Failure => ({
  check: "review",
  where,
  claim: "claim",
  problem: `Problem at ${where}.`,
  dismissed: false,
  ...fields,
});

function fix(failures: Failure[], answers: Record<string, FixAnswer>, input = resume()) {
  return applyFixes(input, fixTargets(input, failures), answers);
}

describe("fixTargets (F68)", () => {
  it("knows what may change at every kind of path, one place per item for its fields", () => {
    const targets = fixTargets(resume(), [
      failure("summary"),
      failure("summary_sources", { check: "deterministic" }),
      failure("skills[0].items[1]"),
      failure("skills[1].category", { check: "deterministic" }),
      failure("experience[0]"),
      failure("experience[0].company", { check: "deterministic" }),
      failure("experience[0].start", { check: "deterministic" }),
      failure("experience[0].bullets[1]"),
      failure("experience[0].sources", { check: "deterministic" }),
      failure("extras.availability[0].bullets[0]"),
      failure("contact.phone", { check: "deterministic" }),
    ]);

    expect(targets.map(({ id, kind, failures }) => [id, kind, failures.length])).toEqual([
      ["summary", "summary", 1],
      ["summary_sources", "sources", 1],
      ["skills[0].items[1]", "line", 1],
      ["skills[1]", "item", 1],
      ["experience[0]", "item", 3],
      ["experience[0].bullets[1]", "line", 1],
      ["experience[0].sources", "sources", 1],
      ["extras.availability[0].bullets[0]", "line", 1],
      ["contact.phone", "contact", 1],
    ]);
  });

  it("never sends a dismissed failure, nor one whose place the resume no longer has", () => {
    const input = resume();
    delete input.contact.work_authorisation;
    const targets = fixTargets(input, [
      failure("experience[0].bullets[0]", { dismissed: true }),
      failure("experience[0].bullets[7]"),
      failure("projects[0]"),
      failure("contact.work_authorisation"),
      failure("something.else"),
    ]);

    expect(targets).toEqual([]);
  });

  it("shows an item's fields without its bullets and sources, and the files its item cites", () => {
    const input = resume();
    const [item, bullet, summary, phone] = fixTargets(input, [
      failure("experience[0].start"),
      failure("experience[0].bullets[0]"),
      failure("summary"),
      failure("contact.phone"),
    ]);

    expect(currentValue(input, item)).toEqual({ role: "Senior Developer", company: "Acme", location: "Dublin, Ireland", start: "2023-01", end: "present" });
    expect(currentValue(input, bullet)).toBe("Led a team of 8.");
    expect(citedFiles(input, bullet)).toEqual([ACME]);
    // The summary is written from the whole profile (F67); a contact field comes from personal.md.
    expect(citedFiles(input, summary)).toEqual([]);
    expect(citedFiles(input, phone)).toEqual(["personal.md"]);
  });
});

describe("applyFixes (F68)", () => {
  it("rewords a line and records its text before and after", () => {
    const { resume: fixed, changes } = fix([failure("experience[0].bullets[0]")], { "experience[0].bullets[0]": { remove: false, value: "Led a team." } });

    expect(fixed.experience[0].bullets).toEqual(["Led a team.", "Cut p95 API latency from 800 ms to 120 ms.", "Ran the on-call rota."]);
    expect(changes).toEqual([{ where: "experience[0].bullets[0]", problem: "Problem at experience[0].bullets[0].", before: "Led a team of 8.", after: "Led a team." }]);
  });

  it("removes several lines of one list, by their places before any removal", () => {
    const { resume: fixed, changes } = fix([failure("experience[0].bullets[0]"), failure("experience[0].bullets[2]")], {
      "experience[0].bullets[0]": { remove: true },
      "experience[0].bullets[2]": { remove: true },
    });

    expect(fixed.experience[0].bullets).toEqual(["Cut p95 API latency from 800 ms to 120 ms."]);
    expect(changes).toEqual([
      { where: "experience[0].bullets[0]", problem: "Problem at experience[0].bullets[0].", before: "Led a team of 8." },
      { where: "experience[0].bullets[2]", problem: "Problem at experience[0].bullets[2].", before: "Ran the on-call rota." },
    ]);
  });

  it("corrects an item's fields, dropping an optional one, and records each failed field's value", () => {
    const { resume: fixed, changes } = fix([failure("experience[0].start", { check: "deterministic" }), failure("experience[0]")], {
      "experience[0]": { remove: false, value: { role: "Developer", company: "Acme", start: "2022-01", end: "present" } },
    });

    expect(fixed.experience[0]).toEqual({
      role: "Developer",
      company: "Acme",
      start: "2022-01",
      end: "present",
      bullets: resume().experience[0].bullets,
      sources: [ACME],
    });
    expect(changes).toEqual([
      { where: "experience[0].start", problem: "Problem at experience[0].start.", before: "2023-01", after: "2022-01" },
      {
        where: "experience[0]",
        problem: "Problem at experience[0].",
        before: "Senior Developer at Acme, Dublin, Ireland, 2023-01 to present",
        after: "Developer at Acme, 2022-01 to present",
      },
    ]);
  });

  it("removes a whole item, and every failure in it is recorded as removed", () => {
    const { resume: fixed, changes } = fix([failure("experience[0].company"), failure("experience[0].bullets[1]")], {
      "experience[0]": { remove: true },
      "experience[0].bullets[1]": { remove: false, value: "Cut latency." },
    });

    expect(fixed.experience).toEqual([]);
    expect(changes.map((change) => [change.where, "after" in change])).toEqual([
      ["experience[0].company", false],
      ["experience[0].bullets[1]", false],
    ]);
  });

  it("removes items of several lists, an extra and a certification", () => {
    const { resume: fixed } = fix([failure("certifications[0]"), failure("extras.availability[0]"), failure("languages[0].level")], {
      "certifications[0]": { remove: true },
      "extras.availability[0]": { remove: true },
      "languages[0]": { remove: false, value: { name: "English", level: "B2" } },
    });

    expect(fixed.certifications).toEqual([]);
    expect(fixed.extras.availability).toEqual([]);
    expect(fixed.languages).toEqual([{ name: "English", level: "B2", sources: ["languages.md"] }]);
  });

  it("corrects a sources list and the summary's, but never removes them or the summary", () => {
    const { resume: fixed, changes } = fix(
      [failure("experience[0].sources"), failure("summary_sources"), failure("summary"), failure("experience[0].bullets[0]")],
      {
        "experience[0].sources": { value: [ACME, "summary.md"] },
        summary_sources: { remove: true },
        summary: { remove: true },
        "experience[0].bullets[0]": { remove: false },
      },
    );

    expect(fixed.experience[0].sources).toEqual([ACME, "summary.md"]);
    expect(fixed.summary_sources).toEqual(["summary.md"]);
    expect(fixed.summary).toBe("Backend developer since 2019.");
    expect(changes).toEqual([{ where: "experience[0].sources", problem: "Problem at experience[0].sources.", before: ACME, after: `${ACME}, summary.md` }]);
  });

  it("removes a contact field or corrects it", () => {
    expect(fix([failure("contact.phone")], { "contact.phone": { remove: true } }).resume.contact).not.toHaveProperty("phone");
    expect(fix([failure("contact.phone")], { "contact.phone": { remove: false, value: "+353 87 111 1111" } }).resume.contact.phone).toBe("+353 87 111 1111");
  });

  it("removes a skill, a group left empty, and a removed implied skill from inferences (Art. II.3)", () => {
    const { resume: fixed } = fix([failure("skills[1].items[0]"), failure("skills[0].items[1]")], {
      "skills[1].items[0]": { remove: true },
      "skills[0].items[1]": { remove: true },
    });

    expect(fixed.skills).toEqual([{ category: "Languages", items: ["TypeScript"] }]);
    expect(fixed.inferences).toEqual([]);
  });

  it("keeps an implied skill another group still lists", () => {
    const input = resume();
    input.skills[0].items.push("Kubernetes");

    expect(fix([failure("skills[1].items[0]")], { "skills[1].items[0]": { remove: true } }, input).resume.inferences).toHaveLength(1);
  });

  it("changes only the places of open failures: an answer for another place, or a bullet in an item's answer, is ignored", () => {
    const input = resume();
    const { resume: fixed, changes } = fix([failure("experience[0].start")], {
      "experience[0]": { remove: false, value: { ...currentValue(input, fixTargets(input, [failure("experience[0].start")])[0]) as object, bullets: ["Made up."] } },
      "experience[0].bullets[0]": { remove: true },
      "education[0]": { remove: true },
    }, input);

    expect(fixed.experience[0].bullets).toEqual(input.experience[0].bullets);
    expect(fixed.education).toEqual(input.education);
    expect(changes).toEqual([]);
  });

  it("orders the experience again when a fix changes a job's dates, recording the change at its path before the fix (F75)", () => {
    const input = resume();
    const initech = {
      role: "Software Developer",
      company: "Initech",
      start: "2019-03",
      end: "2022-12",
      bullets: ["Wrote the billing service."],
      sources: ["experience/2019-03-initech-software-developer.md"],
    };
    input.experience.push(initech);

    const { resume: fixed, changes } = fix([failure("experience[1].start", { check: "deterministic" })], {
      "experience[1]": { remove: false, value: { role: "Software Developer", company: "Initech", start: "2024-03", end: "present" } },
    }, input);

    // Both are current jobs now, so the one that started later comes first; only its dates changed.
    expect(fixed.experience).toEqual([{ ...initech, start: "2024-03", end: "present" }, input.experience[0]]);
    expect(changes).toEqual([{ where: "experience[1].start", problem: "Problem at experience[1].start.", before: "2019-03", after: "2024-03" }]);
  });

  it("leaves the resume it was given unchanged", () => {
    const input = resume();
    const copy = structuredClone(input);

    fix([failure("experience[0].bullets[0]")], { "experience[0].bullets[0]": { remove: true } }, input);

    expect(input).toEqual(copy);
  });
});

describe("textAt", () => {
  it("reads a claim's text, a field's value, or a list joined", () => {
    const input = resume();

    expect(textAt(input, "experience[0]")).toBe("Senior Developer at Acme, Dublin, Ireland, 2023-01 to present");
    expect(textAt(input, "experience[0].start")).toBe("2023-01");
    expect(textAt(input, "summary_sources")).toBe("summary.md");
    expect(textAt(input, "projects[3]")).toBeUndefined();
  });
});
