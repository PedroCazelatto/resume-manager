import { describe, expect, it } from "vitest";
import { reviewResumeSystem } from "./review-resume";

const system = reviewResumeSystem({ code: "en", name: "English" });

describe("reviewResumeSystem (F67)", () => {
  it("asks for the exact words of the claim that the profile doesn't support", () => {
    expect(system).toContain(`"unsupported": every unsupported claim, with its "id", a "quote", and a "problem".`);
    expect(system).toContain(
      `- "quote": the exact words of that claim's "text" that the files don't support, copied from that claim, never from another claim or from the files.`,
    );
  });

  it("asks for a problem worded from the resume's side, not as what the files lack", () => {
    expect(system).toContain(
      `- "problem": one short sentence in English saying what the resume claims that the files don't state, e.g. "Claims a team of 8; the cited files give no team size."`,
    );
    expect(system).not.toContain("saying what the files don't state");
    expect(system).toContain("never flag a claim for something it doesn't say, or for what the profile lacks");
  });

  it("judges the summary, which cites nothing, against the whole profile", () => {
    expect(system).toContain(`A claim with no sources (the summary, a skill) is supported when any file states it.`);
  });
});

describe("reviewResumeSystem (F76)", () => {
  it("supports the same meaning in other words, with its examples", () => {
    expect(system).toContain(
      `- A claim is supported when its files state the same meaning in other words: synonyms and near-synonyms (e.g. "built from scratch" and "built from the ground up"), a different tense or form (e.g. "started implementing X" and "starting to implement X"), and condensing or combining what several files say.`,
    );
  });

  it("supports a skill stated in any context", () => {
    expect(system).toContain(
      "- A skill is supported when any file states it, in any context: the skills list, a job, a project, a course.",
    );
  });

  it("flags only an added, changed or bigger fact, with examples of what stays unsupported, and supports when in doubt", () => {
    expect(system).toContain(
      `- A claim is unsupported only when it adds a fact, changes one, or makes one bigger than the files state (e.g. "led" for "took part in", "the complete migration" for "a migration")`,
    );
    expect(system).toContain("When in doubt whether two wordings mean the same, the claim is supported.");
  });

  it("keeps the rules of F41 and F67", () => {
    expect(system).toContain(`A number written as a word (e.g. "five years") is a number`);
    expect(system).toContain(`"unsupported": every unsupported claim, with its "id", a "quote", and a "problem".`);
  });
});
