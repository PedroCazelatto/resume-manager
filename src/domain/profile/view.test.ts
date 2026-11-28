import { describe, expect, it } from "vitest";
import { assembleProfile, type Profile, type SourceFile } from "./profile";
import { fieldLabel, profilePage, profileView } from "./view";

// Fictional files, as the example profile's (Art. III.5).
const required: SourceFile[] = [
  {
    file: "personal.md",
    source:
      "---\nemail: jane@example.com\nname: Jane\nnickname: JD\nlocation: { city: Dublin, country: Ireland }\nlinks:\n  - label: Portfolio\n    url: https://jane.example.com\n---\n",
  },
  { file: "summary.md", source: "---\ntarget_roles: [Backend Engineer]\n---\n\n- Goal: a backend role.\n" },
  { file: "skills.md", source: "---\n---\n\n## Cloud\n- AWS\n\n## Data\n- PostgreSQL\n" },
  { file: "languages.md", source: "---\nlanguages: [{ name: English, level: C1 }]\n---\n" },
];

function load(...more: SourceFile[]): Profile {
  const assembled = assembleProfile([...required, ...more]);
  if (!assembled.ok) throw new Error(JSON.stringify(assembled.errors));
  return assembled.profile;
}

const section = (profile: Profile, title: string) => profileView(profile).sections.find((s) => s.title === title)!;

describe("fieldLabel", () => {
  it.each([
    ["name", "Name"],
    ["employment_type", "Employment type"],
    ["work_authorisation", "Work authorisation"],
    ["url", "Url"],
    ["credential_url", "Credential url"],
  ])("%s reads %s", (key, label) => expect(fieldLabel(key)).toBe(label));
});

describe("profileView (F58)", () => {
  it("has the nine sections of the profile, in order, and the person's name", () => {
    const view = profileView(load());
    expect(view.name).toBe("Jane");
    expect(view.sections.map((s) => s.title)).toEqual([
      "Personal",
      "Summary",
      "Skills",
      "Languages",
      "Experience",
      "Education",
      "Projects",
      "Certifications",
      "Extras",
    ]);
  });

  it("leaves a section with no files empty, for the page to say so", () => {
    expect(section(load(), "Projects").files).toEqual([]);
  });

  it("shows a file's fields in the file's order, an unknown one included, with groups and lists", () => {
    const [personal] = section(load(), "Personal").files;
    expect(personal).toEqual({
      path: "personal.md",
      fields: [
        { label: "Email", value: { kind: "text", text: "jane@example.com" } },
        { label: "Name", value: { kind: "text", text: "Jane" } },
        { label: "Nickname", value: { kind: "text", text: "JD" } },
        {
          label: "Location",
          value: {
            kind: "group",
            fields: [
              { label: "City", value: { kind: "text", text: "Dublin" } },
              { label: "Country", value: { kind: "text", text: "Ireland" } },
            ],
          },
        },
        {
          label: "Links",
          value: {
            kind: "list",
            items: [
              {
                kind: "group",
                fields: [
                  { label: "Label", value: { kind: "text", text: "Portfolio" } },
                  { label: "Url", value: { kind: "link", href: "https://jane.example.com" } },
                ],
              },
            ],
          },
        },
      ],
      text: "",
    });
  });

  it("keeps the body's line breaks, without the blank lines around it, and shows no fields for a file without them", () => {
    const [skills] = section(load(), "Skills").files;
    expect(skills).toEqual({ path: "skills.md", fields: [], text: "## Cloud\n- AWS\n\n## Data\n- PostgreSQL" });
  });

  it("names each item as the Sources list does, with the files in file-name order", () => {
    const profile = load(
      { file: "experience/2023-01-acme.md", source: "---\ncompany: Acme\nrole: Senior Developer\nstart: 2023-01\nend: present\ntags: [aws]\n---\n- Led a migration.\n" },
      { file: "experience/2019-03-initech.md", source: "---\ncompany: Initech\nrole: Developer\nstart: 2019-03\nend: 2022-12\n---\n" },
      { file: "education/2015-usp.md", source: "---\ninstitution: USP\ndegree: BSc\nstart: 2015-02\nend: 2018-12\n---\n" },
      { file: "projects/open-invoice.md", source: "---\nname: Open Invoice\nurl: http://open-invoice.example.com\n---\n" },
      { file: "certifications/2024-06-aws.md", source: "---\nname: AWS SAA\nissuer: Amazon Web Services\ndate: 2024-06\n---\n" },
      { file: "extras/mentor.md", source: "---\ntype: volunteering\ntitle: Volunteer mentor\n---\n" },
    );
    const experience = section(profile, "Experience").files;
    expect(experience.map(({ path, name }) => ({ path, name }))).toEqual([
      { path: "experience/2019-03-initech.md", name: "Developer · Initech" },
      { path: "experience/2023-01-acme.md", name: "Senior Developer · Acme" },
    ]);
    expect(experience[1].fields.find((f) => f.label === "Tags")?.value).toEqual({ kind: "list", items: [{ kind: "text", text: "aws" }] });
    expect(experience[1].text).toBe("- Led a migration.");
    expect(section(profile, "Education").files[0].name).toBe("BSc · USP");
    expect(section(profile, "Projects").files[0]).toMatchObject({
      name: "Open Invoice",
      fields: [{ label: "Name" }, { label: "Url", value: { kind: "link", href: "http://open-invoice.example.com" } }],
    });
    expect(section(profile, "Certifications").files[0]).toMatchObject({ name: "AWS SAA", text: "" });
    expect(section(profile, "Extras").files[0].name).toBe("Volunteer mentor");
    // The one-file sections have no item name.
    expect(section(profile, "Summary").files[0].name).toBeUndefined();
  });
});

describe("profilePage (F58)", () => {
  it("shows an invalid profile's problems, with each file's path, under the folder name", () => {
    const loaded = assembleProfile([...required.slice(1), { file: "personal.md", source: "No frontmatter.\n" }]);
    const page = profilePage("jane-doe", loaded);
    expect(page).toEqual({
      ok: false,
      heading: "jane-doe",
      errors: [{ file: "personal.md", problems: [expect.stringContaining("frontmatter")] }],
    });
  });

  it("shows a valid profile's files", () => {
    const page = profilePage("jane-doe", { ok: true, profile: load() });
    expect(page.ok && page.view.name).toBe("Jane");
  });
});
