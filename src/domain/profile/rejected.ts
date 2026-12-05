import { parseFrontmatter, patchFrontmatter, stringifyFrontmatter } from "../shared/markdown/frontmatter";
import { listProfileFiles, type Profile } from "./profile";
import type { ProfileFile } from "./validate";

// The implied skills the user rejected, kept in skills.md's `rejected` field: the model never
// proposes them again (Art. II.3, IV.5, F63).

/** A skill's name as two names are compared: trimmed, ignoring case. */
export const skillKey = (skill: string) => skill.trim().toLowerCase();

/** The profile's rejected skills, as skills.md writes them. */
export function rejectedSkills(profile: Pick<Profile, "skills">): string[] {
  return profile.skills.data.rejected ?? [];
}

/** True when the list holds this skill, ignoring case and surrounding spaces. */
export function isRejected(rejected: readonly string[], skill: string): boolean {
  return rejected.some((name) => skillKey(name) === skillKey(skill));
}

/**
 * skills.md with the skill added at the end of its `rejected` list, every other field and the body
 * kept (Art. IV.7). Null when the list holds it already, or the name is empty or longer than one line.
 */
export function addRejected(skillsSource: string, rejected: readonly string[], skill: string): string | null {
  const name = skill.trim();
  if (name === "" || /[\r\n]/.test(name) || isRejected(rejected, name)) return null;
  return patchFrontmatter(skillsSource, { rejected: [...rejected, name] });
}

/**
 * The profile's files as the model reads them: skills.md without its `rejected` list, which says
 * what the user doesn't claim, not what they know. The tailoring prompt names those skills on
 * their own (F63).
 */
export function profileFilesForModel(profile: Profile): ProfileFile[] {
  return listProfileFiles(profile).map((file) => (file.kind === "skills" ? { ...file, source: withoutRejected(file.source) } : file));
}

function withoutRejected(source: string): string {
  const parsed = parseFrontmatter(source);
  if (!parsed.ok || !("rejected" in parsed.data)) return source;
  const data = { ...parsed.data };
  delete data.rejected;
  return stringifyFrontmatter(data, parsed.body);
}
