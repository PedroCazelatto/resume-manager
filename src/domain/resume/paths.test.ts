import { describe, expect, it } from "vitest";
import { resumeFixture } from "./fixture.testing";
import { citedAt, place, valueAt } from "./paths";

// Fictional resume content (Art. III.5).

const ACME = "experience/2023-01-acme-senior-developer.md";

describe("citedAt (F71)", () => {
  const resume = resumeFixture();

  it("gives an item's sources for its bullets, its fields and itself", () => {
    expect(citedAt(resume, "experience[0].bullets[0]")).toEqual([ACME]);
    expect(citedAt(resume, "experience[0].start")).toEqual([ACME]);
    expect(citedAt(resume, "experience[0]")).toEqual([ACME]);
    expect(citedAt(resume, "certifications[0]")).toEqual(["certifications/2024-06-aws-solutions-architect.md"]);
  });

  it("gives the summary's sources for the summary", () => {
    expect(citedAt(resume, "summary")).toEqual(["summary.md"]);
    expect(citedAt(resume, "summary_sources")).toEqual(["summary.md"]);
  });

  it("gives none for skills and contact fields", () => {
    expect(citedAt(resume, "skills[0].items[0]")).toEqual([]);
    expect(citedAt(resume, "skills[0].category")).toEqual([]);
    expect(citedAt(resume, "contact.phone")).toEqual([]);
  });

  it("gives none for a place the resume no longer has", () => {
    expect(citedAt(resume, "experience[0].bullets[4]")).toEqual([]);
    expect(citedAt(resume, "experience[3]")).toEqual([]);
    expect(citedAt(resume, "extras.award[0].bullets[0]")).toEqual([]);
  });
});

describe("paths", () => {
  it("reads values and places", () => {
    const resume = resumeFixture();

    expect(valueAt(resume, "experience[0].bullets[0]")).toBe("Cut p95 API latency from 800 ms to 120 ms.");
    expect(place("extras.award[2].bullets[1]")).toEqual({ list: "extras.award", index: 2, rest: ["bullets", 1] });
    expect(place("contact.phone")).toBeNull();
  });
});
