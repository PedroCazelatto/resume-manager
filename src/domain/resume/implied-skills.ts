import { skillKey } from "../profile/rejected";
import type { Inference, ResumeFile } from "./schema";

// The implied skills waiting for the user's decision, across the profile's resumes (Art. II.3,
// F63): the home page lists each once, and deciding it decides it in every resume where it waits.

/** What the home page reads of one resume. */
export interface ResumeInferences {
  /** The application's ID. */
  id: string;
  /** What the resume's link reads: the job's title and company, or its link. */
  title: string;
  generatedAt: ResumeFile["generated_at"];
  inferences: Inference[];
}

/** One row of the home page's "Implied skills" card. */
export interface ImpliedSkillRow {
  /** As its newest resume writes it. */
  skill: string;
  /** Why, and the profile files that imply it, from its newest resume. */
  reason: string;
  sources: string[];
  /** The resumes it waits in, newest first. */
  resumes: { id: string; title: string }[];
}

/**
 * The pending implied skills of the resumes, one row per skill: the same name in any case counts
 * once. Each row takes its name, reason and sources from the newest resume it waits in. The rows
 * are sorted by name.
 */
export function impliedSkillRows(resumes: readonly ResumeInferences[]): ImpliedSkillRow[] {
  const newestFirst = [...resumes].sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt) || a.id.localeCompare(b.id));
  const rows = new Map<string, ImpliedSkillRow>();
  for (const resume of newestFirst) {
    for (const inference of resume.inferences) {
      if (inference.status !== "pending") continue;
      const key = skillKey(inference.skill);
      const row = rows.get(key);
      if (!row) {
        rows.set(key, {
          skill: inference.skill.trim(),
          reason: inference.reason,
          sources: inference.sources,
          resumes: [{ id: resume.id, title: resume.title }],
        });
      } else if (!row.resumes.some((other) => other.id === resume.id)) {
        row.resumes.push({ id: resume.id, title: resume.title });
      }
    }
  }
  return [...rows.values()].sort((a, b) => skillKey(a.skill).localeCompare(skillKey(b.skill)) || a.skill.localeCompare(b.skill));
}

/**
 * A resume's implied skills with this one decided wherever it is pending, under any case. Null
 * when it isn't pending in this resume, so the resume stays as it is.
 */
export function decideSkill(inferences: readonly Inference[], skill: string, status: "approved" | "rejected"): Inference[] | null {
  const pending = (inference: Inference) => inference.status === "pending" && skillKey(inference.skill) === skillKey(skill);
  if (!inferences.some(pending)) return null;
  return inferences.map((inference) => (pending(inference) ? { ...inference, status } : inference));
}
