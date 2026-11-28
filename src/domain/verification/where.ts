import type { ResumeContent } from "../resume/schema";
import { EXTRA_SECTIONS } from "../resume/sources";

// Where a failed check points, in plain words (F60): the section, then the item named by the
// resume's own text as the Sources list names it (F18), then the bullet or the field. The paths
// are the ones `claims.ts` and `checks.ts` give, such as `experience[0].bullets[2]`.

type Section = "experience" | "education" | "projects" | "certifications" | "languages";

const SECTIONS: Record<Section, { title: string; name: (resume: ResumeContent, i: number) => string | undefined }> = {
  experience: { title: "Experience", name: (r, i) => r.experience[i] && `${r.experience[i].role} · ${r.experience[i].company}` },
  education: { title: "Education", name: (r, i) => r.education[i] && `${r.education[i].degree} · ${r.education[i].institution}` },
  projects: { title: "Projects", name: (r, i) => r.projects[i]?.name },
  certifications: { title: "Certifications", name: (r, i) => r.certifications[i]?.name },
  languages: { title: "Languages", name: (r, i) => r.languages[i]?.name },
};

/** `name[3]` → `["name", 3]`; a part without an index → `[part, null]`. */
function indexed(part: string): [string, number | null] {
  const match = /^([a-z_]+)\[(\d+)\]$/.exec(part);
  return match ? [match[1], Number(match[2])] : [part, null];
}

/** A field's name, readable and lowercase: `work_authorisation` → `work authorisation`. */
const field = (name: string) => name.replace(/_/g, " ").toLowerCase();

/** The parts after an item: a bullet counted from 1, or a field. */
function rest(parts: string[]): string[] {
  return parts.map((part) => {
    const [name, index] = indexed(part);
    if (name === "bullets" && index !== null) return `bullet ${index + 1}`;
    return index === null ? field(name) : `${field(name)} ${index + 1}`;
  });
}

/**
 * A check's place in plain words, e.g. `Experience, Senior Developer · Acme, bullet 3`. An item
 * the resume no longer has, as after an edit that removed it, is counted from 1 instead
 * (`Experience, item 3`). A path of another shape is shown as it is.
 */
export function describeWhere(where: string, resume: ResumeContent): string {
  const [head = "", ...parts] = where.split(".");
  const [name, index] = indexed(head);
  const join = (...words: string[]) => words.join(", ");

  if (name === "summary" && index === null && parts.length === 0) return "Summary";
  if (name === "summary_sources" && index === null && parts.length === 0) return "Summary, sources";
  if (name === "contact" && index === null && parts.length > 0) return join("Contact", ...rest(parts));

  if (name === "skills" && index !== null) {
    const group = resume.skills[index];
    const [first, ...after] = parts;
    const [itemField, item] = first === undefined ? ["", null] : indexed(first);
    const groupName = group?.category ?? `group ${index + 1}`;
    if (itemField === "items" && item !== null) {
      return join("Skills", groupName, group?.items[item] ?? `item ${item + 1}`, ...rest(after));
    }
    return join("Skills", groupName, ...rest(parts));
  }

  if (name in SECTIONS && index !== null) {
    const section = SECTIONS[name as Section];
    return join(section.title, section.name(resume, index) ?? `item ${index + 1}`, ...rest(parts));
  }

  if (name === "extras" && index === null && parts.length > 0) {
    const [type, i] = indexed(parts[0]);
    if (type in EXTRA_SECTIONS && i !== null) {
      const kind = type as keyof ResumeContent["extras"];
      return join(EXTRA_SECTIONS[kind], resume.extras[kind][i]?.title ?? `item ${i + 1}`, ...rest(parts.slice(1)));
    }
  }

  return where;
}
