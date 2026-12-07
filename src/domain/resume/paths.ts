import type { ResumeContent } from "./schema";

// The places in a resume that verification names, as paths such as `experience[0].bullets[1]`,
// `extras.award[0].title` or `contact.phone` (the paths `claims.ts` and `checks.ts` give).

export const EXTRA_TYPES = ["volunteering", "award", "publication", "interest", "availability", "other"] as const;
export const SECTIONS = ["experience", "education", "projects", "certifications", "languages", "skills"] as const;

/** A list of items: a section, or one kind of extra (`extras.award`). */
export type ItemList = (typeof SECTIONS)[number] | `extras.${(typeof EXTRA_TYPES)[number]}`;

/** `extras.award[0].bullets[1]` → `["extras", "award", 0, "bullets", 1]`. */
function tokens(where: string): (string | number)[] {
  return (where.match(/[a-z_]+|\d+/g) ?? []).map((token) => (/^\d+$/.test(token) ? Number(token) : token));
}

/** The value at a path, or undefined when the resume has nothing there. */
export function valueAt(resume: ResumeContent, where: string): unknown {
  let current: unknown = resume;
  for (const token of tokens(where)) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string | number, unknown>)[token];
  }
  return current;
}

/** Where a path sits: its list of items, the item's index, and what follows; null outside a list. */
export function place(where: string): { list: ItemList; index: number; rest: (string | number)[] } | null {
  const [head, ...after] = tokens(where);
  if (head === "extras") {
    const [type, index, ...rest] = after;
    if (typeof type !== "string" || !(EXTRA_TYPES as readonly string[]).includes(type) || typeof index !== "number") return null;
    return { list: `extras.${type}` as ItemList, index, rest };
  }
  const [index, ...rest] = after;
  if (typeof head !== "string" || !(SECTIONS as readonly string[]).includes(head) || typeof index !== "number") return null;
  return { list: head as ItemList, index, rest };
}

/** An item's own path, e.g. `experience[0]`. */
export const itemPath = (list: ItemList, index: number) => `${list}[${index}]`;

/**
 * The profile files the line at a path cites, for a verification problem's 'i' (F71): its item's
 * `sources`, or `summary_sources` for the summary. Skills and contact fields cite none, and neither
 * does a path the resume no longer has.
 */
export function citedAt(resume: ResumeContent, where: string): string[] {
  if (valueAt(resume, where) === undefined) return [];
  if (where === "summary" || where === "summary_sources") return resume.summary_sources;
  const at = place(where);
  if (!at || at.list === "skills") return [];
  const item = valueAt(resume, itemPath(at.list, at.index)) as { sources?: string[] };
  return item.sources ?? [];
}
