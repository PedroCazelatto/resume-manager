import { describe, expect, it } from "vitest";
import { parseFrontmatter } from "../shared/markdown/frontmatter";
import { assembleProfile, type SourceFile } from "./profile";
import { addRejected, isRejected, profileFilesForModel, rejectedSkills } from "./rejected";

// A fictional profile (Art. III.5).
const SKILLS = "---\nnote: mine\nrejected:\n  - Kubernetes\n---\n\n## Languages\n- TypeScript\n";

function profile(skills = SKILLS) {
  const sources: SourceFile[] = [
    { file: "personal.md", source: "---\nname: Jane Doe\nemail: jane@example.com\nlocation: { city: Dublin, country: Ireland }\n---\n" },
    { file: "summary.md", source: "---\n---\nGoals.\n" },
    { file: "skills.md", source: skills },
    { file: "languages.md", source: "---\nlanguages: [{ name: English, level: C1 }]\n---\n" },
  ];
  const result = assembleProfile(sources);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.profile;
}

describe("the rejected skills (Art. II.3, IV.5, F63)", () => {
  it("are read from skills.md's `rejected` field, none when it has none", () => {
    expect(rejectedSkills(profile())).toEqual(["Kubernetes"]);
    expect(rejectedSkills(profile("---\n---\n## Languages\n- TypeScript\n"))).toEqual([]);
  });

  it("are matched ignoring case and surrounding spaces", () => {
    expect(isRejected(["Kubernetes"], " kubernetes ")).toBe(true);
    expect(isRejected(["Kubernetes"], "Kube")).toBe(false);
  });

  it("grow by one, keeping every other field and the body", () => {
    const next = addRejected(SKILLS, ["Kubernetes"], " Go ");
    const parsed = parseFrontmatter(next ?? "");

    expect(parsed).toEqual({ ok: true, data: { note: "mine", rejected: ["Kubernetes", "Go"] }, body: "\n## Languages\n- TypeScript\n" });
  });

  it("start the field in a file that has none", () => {
    expect(addRejected("---\n---\n## Data\n- Redis\n", [], "Kafka")).toBe("---\nrejected:\n  - Kafka\n---\n## Data\n- Redis\n");
  });

  it("don't take a skill twice, an empty name, or one longer than a line", () => {
    expect(addRejected(SKILLS, ["Kubernetes"], "KUBERNETES")).toBeNull();
    expect(addRejected(SKILLS, ["Kubernetes"], " ")).toBeNull();
    expect(addRejected(SKILLS, ["Kubernetes"], "Go\n- Injected")).toBeNull();
  });

  it("aren't shown to the model with skills.md, whose other fields and body stay; the other files stay as written", () => {
    const files = profileFilesForModel(profile());
    const skills = files.find((file) => file.file === "skills.md")!;

    expect(skills.source).toBe("---\nnote: mine\n---\n\n## Languages\n- TypeScript\n");
    expect(files.find((file) => file.file === "summary.md")!.source).toBe("---\n---\nGoals.\n");
    // A skills.md without the field reaches the model exactly as written.
    const plain = "---\n---\n## Languages\n- TypeScript\n";
    expect(profileFilesForModel(profile(plain)).find((file) => file.file === "skills.md")!.source).toBe(plain);
  });

  it("must be a list of text in skills.md (Art. IV.6)", () => {
    expect(assembleProfile([{ file: "skills.md", source: "---\nrejected: Kubernetes\n---\n" }])).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([expect.objectContaining({ file: "skills.md" })]),
    });
  });
});
