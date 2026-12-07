import { describe, expect, it } from "vitest";
import { AVAILABILITY_RULE, tailorResumeSystem } from "./tailor-resume";
import { VOICE_RULE } from "./voice";

const cases = [
  { maxPages: undefined, rejected: [] },
  { maxPages: 1, rejected: ["Kubernetes"] },
  { maxPages: 2, rejected: [] },
];

function writingRules(system: string): string {
  return system.slice(system.indexOf("Writing:"));
}

describe("tailorResumeSystem", () => {
  it.each(cases)("states the voice rule under Writing (maxPages $maxPages, rejected $rejected)", (input) => {
    const writing = writingRules(tailorResumeSystem(input));

    expect(writing).toContain(`- ${VOICE_RULE}`);
    expect(VOICE_RULE).toContain("implied first person");
    for (const word of ["candidate's name", '"he"', '"she"', '"him"', '"his"', '"her"', '"I"']) {
      expect(VOICE_RULE).toContain(word);
    }
    expect(VOICE_RULE).toContain('"Versatile engineer with…", "Led the migration…"');
  });

  it.each(cases)("states the availability rule under Writing (maxPages $maxPages, rejected $rejected)", (input) => {
    const writing = writingRules(tailorResumeSystem(input));

    expect(writing).toContain(`- ${AVAILABILITY_RULE}`);
    expect(AVAILABILITY_RULE).toContain("state each fact once");
    expect(AVAILABILITY_RULE).toContain("no reasons or explanations");
    expect(AVAILABILITY_RULE).toContain('the title "Available any time except weekday mornings", and one bullet, "Can start immediately"');
  });

  it("keeps both rules beside the English rule", () => {
    const writing = writingRules(tailorResumeSystem({ rejected: [] }));
    const english = writing.indexOf("Write everything in English");

    expect(english).toBeGreaterThan(-1);
    expect(writing.indexOf(VOICE_RULE)).toBeGreaterThan(english);
    expect(writing.indexOf(AVAILABILITY_RULE)).toBeGreaterThan(english);
  });
});
