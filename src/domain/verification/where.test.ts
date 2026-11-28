import { describe, expect, it } from "vitest";
import { resumeFixture } from "../resume/fixture.testing";
import type { ResumeContent } from "../resume/schema";
import { describeWhere } from "./where";

// Fictional resume content (Art. III.5), with a project and a volunteering item added.
function resume(): ResumeContent {
  const content = resumeFixture();
  content.projects = [{ name: "Open Invoice", role: "Maintainer", start: "2021-06", end: "present", bullets: ["Generates PDF invoices."], sources: ["projects/open-invoice.md"] }];
  content.extras.volunteering = [{ title: "Volunteer mentor", bullets: ["Teaches Python."], sources: ["extras/liffey-code-club-mentor.md"] }];
  return content;
}

describe("describeWhere (F60)", () => {
  it.each([
    ["summary", "Summary"],
    ["summary_sources", "Summary, sources"],
    ["contact.phone", "Contact, phone"],
    ["contact.work_authorisation", "Contact, work authorisation"],
    ["skills[0].items[1]", "Skills, Languages, Python"],
    ["skills[0].category", "Skills, Languages, category"],
    ["experience[0]", "Experience, Senior Developer · Acme"],
    ["experience[0].bullets[0]", "Experience, Senior Developer · Acme, bullet 1"],
    ["experience[0].company", "Experience, Senior Developer · Acme, company"],
    ["experience[0].sources", "Experience, Senior Developer · Acme, sources"],
    ["education[0].institution", "Education, Bachelor of Science · Universidade de São Paulo, institution"],
    ["projects[0].start", "Projects, Open Invoice, start"],
    ["projects[0].bullets[0]", "Projects, Open Invoice, bullet 1"],
    ["certifications[0]", "Certifications, AWS Certified Solutions Architect – Associate"],
    ["languages[0]", "Languages, English"],
    ["languages[0].sources", "Languages, English, sources"],
    ["extras.volunteering[0]", "Volunteering, Volunteer mentor"],
    ["extras.volunteering[0].bullets[0]", "Volunteering, Volunteer mentor, bullet 1"],
  ])("%s reads %s", (where, words) => expect(describeWhere(where, resume())).toBe(words));

  it("counts an item the resume no longer has from 1", () => {
    expect(describeWhere("experience[2].bullets[1]", resume())).toBe("Experience, item 3, bullet 2");
    expect(describeWhere("skills[3].items[0]", resume())).toBe("Skills, group 4, item 1");
    expect(describeWhere("skills[0].items[9]", resume())).toBe("Skills, Languages, item 10");
    expect(describeWhere("extras.award[0]", resume())).toBe("Award, item 1");
  });

  it("shows a path of another shape as it is", () => {
    expect(describeWhere("something[0].else", resume())).toBe("something[0].else");
  });
});
