import { describe, expect, it } from "vitest";
import { decideSkill, impliedSkillRows, type ResumeInferences } from "./implied-skills";
import type { Inference } from "./schema";

// Fictional resumes (Art. III.5). The IDs stand for application folders' UUIDs.

const skill = (name: string, status: Inference["status"] = "pending", reason = `Why ${name}.`, sources = ["experience/a.md"]): Inference => ({
  skill: name,
  sources,
  reason,
  status,
});
const resume = (id: string, generatedAt: string, inferences: Inference[]): ResumeInferences => ({ id, title: `Job ${id}`, generatedAt, inferences });

describe("impliedSkillRows (F63)", () => {
  it("lists each pending skill once, in any case, with its newest resume's name, reason and sources, and its resumes newest first", () => {
    const rows = impliedSkillRows([
      resume("old", "2026-11-10T10:00:00Z", [skill("kubernetes", "pending", "Old reason.", ["experience/old.md"])]),
      resume("new", "2026-11-20T10:00:00Z", [skill("Kubernetes ", "pending", "New reason.", ["experience/new.md"])]),
    ]);

    expect(rows).toEqual([
      {
        skill: "Kubernetes",
        reason: "New reason.",
        sources: ["experience/new.md"],
        resumes: [
          { id: "new", title: "Job new" },
          { id: "old", title: "Job old" },
        ],
      },
    ]);
  });

  it("leaves out approved and rejected skills, and sorts the rows by name", () => {
    const rows = impliedSkillRows([
      resume("a", "2026-11-10T10:00:00Z", [skill("Terraform"), skill("Go", "approved"), skill("ansible"), skill("Rust", "rejected")]),
    ]);

    expect(rows.map((row) => row.skill)).toEqual(["ansible", "Terraform"]);
  });

  it("lists a resume once even when it names the skill twice", () => {
    const [row] = impliedSkillRows([resume("a", "2026-11-10T10:00:00Z", [skill("Go"), skill("go")])]);

    expect(row.resumes).toEqual([{ id: "a", title: "Job a" }]);
  });

  it("has no rows without pending skills", () => {
    expect(impliedSkillRows([])).toEqual([]);
    expect(impliedSkillRows([resume("a", "2026-11-10T10:00:00Z", [skill("Go", "approved")])])).toEqual([]);
  });
});

describe("decideSkill (F63)", () => {
  it("decides the skill wherever it is pending, in any case, and leaves the others", () => {
    const inferences = [skill("Kubernetes"), skill("kubernetes"), skill("Go"), skill("KUBERNETES", "rejected")];

    expect(decideSkill(inferences, " Kubernetes", "approved")).toEqual([
      skill("Kubernetes", "approved"),
      skill("kubernetes", "approved"),
      skill("Go"),
      skill("KUBERNETES", "rejected"),
    ]);
  });

  it("answers null when the skill isn't pending in the resume", () => {
    expect(decideSkill([skill("Go", "approved")], "Go", "rejected")).toBeNull();
    expect(decideSkill([skill("Go")], "Rust", "approved")).toBeNull();
  });
});
