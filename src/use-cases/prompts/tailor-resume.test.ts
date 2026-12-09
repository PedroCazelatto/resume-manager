import { describe, expect, it } from "vitest";
import { AVAILABILITY_RULE, buildTailorResumePrompt, layoutForModel, tailorResumeSystem } from "./tailor-resume";
import { SUMMARY_RULE, VOICE_RULE } from "./voice";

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

  it.each(cases)("states the summary rule under Writing (maxPages $maxPages, rejected $rejected)", (input) => {
    const writing = writingRules(tailorResumeSystem(input));

    expect(writing).toContain(`- ${SUMMARY_RULE}`);
    expect(SUMMARY_RULE).toContain("Write the resume's summary from the whole profile");
    expect(SUMMARY_RULE).toContain("summary.md holds only the candidate's goals and target roles");
    expect(SUMMARY_RULE).toContain("not as the text of the summary");
  });

  it("keeps both rules beside the English rule", () => {
    const writing = writingRules(tailorResumeSystem({ rejected: [] }));
    const english = writing.indexOf("Write everything in English");

    expect(english).toBeGreaterThan(-1);
    expect(writing.indexOf(VOICE_RULE)).toBeGreaterThan(english);
    expect(writing.indexOf(AVAILABILITY_RULE)).toBeGreaterThan(english);
  });
});

describe("layoutForModel (F70)", () => {
  it("drops inline SVG icons and Handlebars comments, and keeps every placeholder", () => {
    const layout = [
      "{{!-- Icons: Phosphor (MIT). --}}",
      "{{! short comment }}",
      '<a href="{{url}}">{{~#if (eq (linkKind url) "github")~}}<svg viewBox="0 0 256 256" aria-hidden="true"><path d="M1,2Z"/></svg>{{~else~}}<SVG><path d="M3,4Z"/></SVG>{{~/if~}}{{linkText url}}</a>',
      "{{~!-- trimmed comment --~}}<h1>{{name}}</h1>",
    ].join("\n");

    expect(layoutForModel(layout)).toBe(
      ["", "", '<a href="{{url}}">{{~#if (eq (linkKind url) "github")~}}{{~else~}}{{~/if~}}{{linkText url}}</a>', "<h1>{{name}}</h1>"].join("\n"),
    );
  });

  it("is what the tailoring prompt sends as the layout", () => {
    const prompt = buildTailorResumePrompt({
      files: [],
      posting: "p",
      analysis: "a",
      rules: "r",
      layout: '{{!-- note --}}<p>{{#each contact.links}}<svg><path d="M0Z"/></svg>{{url}}{{/each}}</p>',
      rejected: [],
    });

    expect(prompt).toContain("<template_layout>\n<p>{{#each contact.links}}{{url}}{{/each}}</p>\n</template_layout>");
  });
});
