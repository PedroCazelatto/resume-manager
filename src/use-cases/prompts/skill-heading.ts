// Prompt for the run that writes an approved implied skill into skills.md: the model picks the
// `##` heading it goes under (constitution Art. II.3; backlog F63).

export const SKILL_HEADING_SYSTEM = `You file one skill in a candidate's skills file, for a resume tool.

The file groups skills under "##" headings, each followed by a list. It is between <skills_file> and </skills_file>. The skill is between <skill> and </skill>.

- Answer with the heading the skill fits best. Prefer one of the file's headings, written exactly as the file writes it.
- Only when none fits, name a new heading: short, in the style of the file's headings.
- Answer with the heading only, without "##".`;

/** Neutralises tags that could close a delimited block early. */
function escapeTag(text: string, tag: string): string {
  return text.replace(new RegExp(`<(/?)(${tag})\\b`, "gi"), "<$1 $2");
}

/** The skills file's body, without its frontmatter, and the skill to file. */
export function buildSkillHeadingPrompt(skillsBody: string, skill: string): string {
  return [
    `<skills_file>\n${escapeTag(skillsBody, "skills_file").trim()}\n</skills_file>`,
    `<skill>\n${escapeTag(skill, "skill").trim()}\n</skill>`,
  ].join("\n\n");
}
