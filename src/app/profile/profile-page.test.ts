import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import { profilePage, type ProfileView } from "@/domain/profile/view";
import { copyExampleProfile } from "@/adapters/fs/example-profile.testing";

// What the profile page gets of the example profile (Art. III.5), read as the page reads it:
// through the profile repository, then the domain's view (F58). A scratch copy takes the changes.

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "resume-profile-page-"));
  await copyExampleProfile(path.join(dir, "jane-doe"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function page() {
  return profilePage("jane-doe", await createFsProfileRepository(dir).loadProfile("jane-doe"));
}

async function view(): Promise<ProfileView> {
  const shown = await page();
  if (!shown.ok) throw new Error(JSON.stringify(shown.errors));
  return shown.view;
}

describe("the profile page of the example profile (F58)", () => {
  it("gets every file of each section, in file-name order, headed by its item name and path", async () => {
    const { name, sections } = await view();
    expect(name).toBe("Jane Doe");
    expect(sections.map(({ title, files }) => ({ title, files: files.map(({ path, name }) => ({ path, name })) }))).toEqual([
      { title: "Personal", files: [{ path: "personal.md" }] },
      { title: "Summary", files: [{ path: "summary.md" }] },
      { title: "Skills", files: [{ path: "skills.md" }] },
      { title: "Languages", files: [{ path: "languages.md" }] },
      {
        title: "Experience",
        files: [
          { path: "experience/2019-03-initech-software-developer.md", name: "Software Developer · Initech" },
          { path: "experience/2023-01-acme-senior-developer.md", name: "Senior Developer · Acme" },
        ],
      },
      { title: "Education", files: [{ path: "education/2015-usp-bsc-computer-science.md", name: "Bachelor of Science · Universidade de São Paulo" }] },
      { title: "Projects", files: [{ path: "projects/open-invoice.md", name: "Open Invoice" }] },
      {
        title: "Certifications",
        files: [{ path: "certifications/2024-06-aws-solutions-architect.md", name: "AWS Certified Solutions Architect – Associate" }],
      },
      { title: "Extras", files: [{ path: "extras/liffey-code-club-mentor.md", name: "Volunteer mentor, Liffey Code Club" }] },
    ]);
  });

  it("gets each file's fields as labelled values in the file's order, and its body as plain text", async () => {
    const { sections } = await view();
    const [acme] = sections.find((s) => s.title === "Experience")!.files.slice(1);
    expect(acme.fields.map((f) => f.label)).toEqual(["Company", "Role", "Location", "Start", "End", "Employment type", "Tags"]);
    expect(acme.fields[4].value).toEqual({ kind: "text", text: "present" });
    expect(acme.text.split("\n")).toHaveLength(4);
    const [certification] = sections.find((s) => s.title === "Certifications")!.files;
    expect(certification.fields.at(-1)).toEqual({
      label: "Credential url",
      value: { kind: "link", href: "https://credentials.example.com/jane-doe/aws-saa" },
    });
    expect(certification.text).toBe("");
    const [personal] = sections[0].files;
    expect(personal.fields.find((f) => f.label === "Email")?.value).toEqual({ kind: "text", text: "jane.doe@example.com" });
  });

  it("keeps a field the schema doesn't know, where the file has it", async () => {
    const file = path.join(dir, "jane-doe", "projects", "open-invoice.md");
    await writeFile(file, (await readFile(file, "utf8")).replace("role: Maintainer\n", "role: Maintainer\nstars: 120\n"));
    const project = (await view()).sections.find((s) => s.title === "Projects")!.files[0];
    expect(project.fields.map((f) => f.label)).toEqual(["Name", "Role", "Stars", "Url", "Start", "End", "Tags"]);
    expect(project.fields[2].value).toEqual({ kind: "text", text: "120" });
  });

  it("gets an invalid file's path and problem instead of the files, under the folder name", async () => {
    await writeFile(path.join(dir, "jane-doe", "education", "2015-usp-bsc-computer-science.md"), "---\ninstitution: USP\n---\n");
    expect(await page()).toEqual({
      ok: false,
      heading: "jane-doe",
      errors: [{ file: "education/2015-usp-bsc-computer-science.md", problems: expect.arrayContaining([expect.stringContaining("degree")]) }],
    });
  });
});
