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
