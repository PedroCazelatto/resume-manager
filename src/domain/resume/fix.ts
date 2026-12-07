import { z } from "zod";
import { resumeClaims } from "../verification/claims";
import type { Failure } from "../verification/schema";
import { resumeContentSchema, type ResumeContent, type ResumeFile } from "./schema";

// The model fixes what verification found (Art. II.5, VI.5; F68): each open failure's line is
// reworded to what its cited files state, or removed, never adding a fact (Art. II.1). These
// functions say what a fix may change at each failure's place, and apply the model's answer so
// that only those places change. The paths are the ones `claims.ts` and `checks.ts` give.

const EXTRA_TYPES = ["volunteering", "award", "publication", "interest", "availability", "other"] as const;
const SECTIONS = ["experience", "education", "projects", "certifications", "languages", "skills"] as const;

/** A list of items: a section, or one kind of extra (`extras.award`). */
export type ItemList = (typeof SECTIONS)[number] | `extras.${(typeof EXTRA_TYPES)[number]}`;

const shape = resumeContentSchema.shape;
const extra = shape.extras.shape.award.element.omit({ bullets: true, sources: true });

/** The fields of an item a fix may correct: all but its bullets, skills and sources. */
export const ITEM_HEADERS = {
  experience: shape.experience.element.omit({ bullets: true, sources: true }),
  education: shape.education.element.omit({ bullets: true, sources: true }),
  projects: shape.projects.element.omit({ bullets: true, sources: true }),
  certifications: shape.certifications.element.omit({ sources: true }),
  languages: shape.languages.element.omit({ sources: true }),
  skills: shape.skills.element.omit({ items: true }),
  ...(Object.fromEntries(EXTRA_TYPES.map((type) => [`extras.${type}`, extra])) as Record<`extras.${(typeof EXTRA_TYPES)[number]}`, typeof extra>),
} satisfies Record<ItemList, z.ZodObject>;

/** What a fix may do at one place of the resume. */
type FixPlace = {
  /** The place: a failure's path, or for an item's fields, the item's own path (`experience[0]`). */
  id: string;
} & (
  | /** The summary: reworded only, because the resume must have one. */ { kind: "summary" }
  | /** A bullet or a skill: reworded or removed. */ { kind: "line" }
  | /** An item's fields (a skills group's category): corrected, or the whole item removed. */ { kind: "item"; list: ItemList }
  | /** A `sources` list or `summary_sources`: corrected to files of the profile. */ { kind: "sources" }
  | /** An optional contact field: corrected to what personal.md states, or removed. */ { kind: "contact" }
);

/** A place a fix may change, with the open failures found there. */
export type FixTarget = FixPlace & { failures: Failure[] };

/** The model's answer for one place: remove it, or its new value. */
export interface FixAnswer {
  remove?: boolean;
  value?: string | string[] | Record<string, unknown>;
}

/** One change a fix made, for verification.md's `fixes` (Art. IV.5). */
export interface FixChange {
  where: string;
  problem: string;
  before: string;
  /** Absent when the line was removed. */
  after?: string;
}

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

/**
 * The text at a path, as verification shows it: the claim's text for a claim (an item's header
 * reads as one line), otherwise the field's value, a list joined with ", ".
 */
export function textAt(resume: ResumeContent, where: string): string | undefined {
  const claim = resumeClaims(resume, []).find((c) => c.where === where);
  if (claim) return claim.text;
  const value = valueAt(resume, where);
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((v) => typeof v === "string")) return value.join(", ");
  return undefined;
}

/** Where a path sits: its list of items, the item's index, and what follows. */
function place(where: string): { list: ItemList; index: number; rest: (string | number)[] } | null {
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

const itemPath = (list: ItemList, index: number) => `${list}[${index}]`;

/** The place a failure's fix changes, or null for a path of another shape or one the resume no longer has. */
function targetOf(resume: ResumeContent, where: string): FixPlace | null {
  if (valueAt(resume, where) === undefined) return null;
  if (where === "summary") return { id: where, kind: "summary" };
  if (where === "summary_sources") return { id: where, kind: "sources" };
  if (where === "contact.phone" || where === "contact.work_authorisation") return { id: where, kind: "contact" };
  const at = place(where);
  if (!at) return null;
  const [field, index, ...more] = at.rest;
  if (field === undefined) return { id: where, kind: "item", list: at.list };
  if (more.length > 0) return null;
  if (field === "sources" && index === undefined) return { id: where, kind: "sources" };
  if (typeof index === "number") {
    const line = (field === "bullets" && at.list !== "skills") || (field === "items" && at.list === "skills");
    return line ? { id: where, kind: "line" } : null;
  }
  // Any other field of the item: the item's fields are corrected together.
  return typeof field === "string" && field in ITEM_HEADERS[at.list].shape
    ? { id: itemPath(at.list, at.index), kind: "item", list: at.list }
    : null;
}

/**
 * The places a fix changes, one per place, in the order of the failures. Dismissed failures are
 * false alarms and are never fixed; a failure whose path the resume no longer has is left out.
 */
export function fixTargets(resume: ResumeContent, failures: Failure[]): FixTarget[] {
  const targets = new Map<string, FixTarget>();
  for (const failure of failures) {
    if (failure.dismissed) continue;
    const target = targetOf(resume, failure.where);
    if (!target) continue;
    const known = targets.get(target.id);
    if (known) known.failures.push(failure);
    else targets.set(target.id, { ...target, failures: [failure] });
  }
  return [...targets.values()];
}

/** What the model is shown of a place: the line, the item's fields, or the list of files. */
export function currentValue(resume: ResumeContent, target: FixTarget): unknown {
  if (target.kind !== "item") return valueAt(resume, target.id);
  const item = valueAt(resume, target.id) as Record<string, unknown>;
  return Object.fromEntries(Object.keys(ITEM_HEADERS[target.list].shape).flatMap((key) => (key in item ? [[key, item[key]]] : [])));
}

/**
 * The profile files a place's item cites, which its fix may use. The summary and skills cite none,
 * so any file may support them (F67); a contact field comes from personal.md.
 */
export function citedFiles(resume: ResumeContent, target: FixTarget): string[] {
  if (target.kind === "contact") return ["personal.md"];
  const at = place(target.id);
  if (!at || at.list === "skills") return [];
  const item = valueAt(resume, itemPath(at.list, at.index)) as { sources?: string[] } | undefined;
  return item?.sources ?? [];
}

const normalise = (skill: string) => skill.trim().toLowerCase();

/**
 * Applies the model's answers: only the places of `targets` change, so lines that passed
 * verification are never touched (F68). The summary and sources lists can't be removed. Removed
 * lines and items leave their lists, a skills group left empty goes too, and a removed implied
 * skill leaves `inferences` (Art. II.3). Each failure's place that changed is one change, with
 * its text before and after.
 */
export function applyFixes(
  resume: ResumeFile,
  targets: FixTarget[],
  answers: Record<string, FixAnswer | undefined>,
): { resume: ResumeFile; changes: FixChange[] } {
  const edited = structuredClone(resume);
  const removed: FixTarget[] = [];

  for (const target of targets) {
    const answer = answers[target.id];
    if (!answer) continue;
    if (answer.remove === true && target.kind !== "summary" && target.kind !== "sources") {
      removed.push(target);
      continue;
    }
    if (answer.value !== undefined) setValue(edited, target, answer.value);
  }

  const gone = (where: string) =>
    removed.some(({ id }) => where === id || where.startsWith(`${id}.`) || where.startsWith(`${id}[`));
  const changes: FixChange[] = [];
  const paths = [...new Set(targets.flatMap((target) => target.failures.map((failure) => failure.where)))];
  for (const where of paths) {
    const failures = targets.flatMap((target) => target.failures.filter((failure) => failure.where === where));
    const before = textAt(resume, where) || failures[0].claim;
    const after = gone(where) ? undefined : textAt(edited, where);
    if (!gone(where) && after === before) continue;
    const problem = [...new Set(failures.map((failure) => failure.problem))].join("; ");
    changes.push({ where, problem, before, ...(after === undefined ? {} : { after }) });
  }

  return { resume: removeAll(edited, removed), changes };
}

function setValue(resume: ResumeFile, target: FixTarget, value: NonNullable<FixAnswer["value"]>): void {
  if (target.kind === "summary" && typeof value === "string") resume.summary = value;
  else if (target.kind === "contact" && typeof value === "string") {
    resume.contact[target.id === "contact.phone" ? "phone" : "work_authorisation"] = value;
  } else if (target.kind === "sources" && Array.isArray(value)) {
    if (target.id === "summary_sources") resume.summary_sources = value;
    else (valueAt(resume, target.id.replace(/\.sources$/, "")) as { sources: string[] }).sources = value;
  } else if (target.kind === "line" && typeof value === "string") {
    const at = place(target.id)!;
    const [field, index] = at.rest as [string, number];
    (valueAt(resume, `${itemPath(at.list, at.index)}.${field}`) as string[])[index] = value;
  } else if (target.kind === "item" && typeof value === "object" && !Array.isArray(value)) {
    const item = valueAt(resume, target.id) as Record<string, unknown>;
    for (const key of Object.keys(ITEM_HEADERS[target.list].shape)) {
      if (value[key] === undefined) delete item[key];
      else item[key] = value[key];
    }
  }
}

/** Removes the removed places, by their indices before any removal, so several in one list work. */
function removeAll(resume: ResumeFile, removed: FixTarget[]): ResumeFile {
  const lines = new Map<string, Set<number>>();
  const items = new Map<ItemList, Set<number>>();
  const add = <K>(map: Map<K, Set<number>>, key: K, index: number) => map.set(key, (map.get(key) ?? new Set()).add(index));
  const skills = new Set<string>();

  for (const target of removed) {
    if (target.kind === "contact") {
      delete resume.contact[target.id === "contact.phone" ? "phone" : "work_authorisation"];
      continue;
    }
    const at = place(target.id)!;
    if (target.kind === "line") {
      const [field, index] = at.rest as [string, number];
      add(lines, `${itemPath(at.list, at.index)}.${field}`, index);
      if (at.list === "skills") skills.add(normalise(valueAt(resume, target.id) as string));
    } else {
      add(items, at.list, at.index);
      if (at.list === "skills") resume.skills[at.index].items.forEach((skill) => skills.add(normalise(skill)));
    }
  }

  // Lines first: the items that hold them are still at their old indices.
  for (const [list, indices] of lines) {
    const owner = list.slice(0, list.lastIndexOf("."));
    const field = list.slice(list.lastIndexOf(".") + 1);
    const item = valueAt(resume, owner) as Record<string, string[]>;
    item[field] = item[field].filter((_, i) => !indices.has(i));
    // A skills group whose every skill was removed goes too.
    const at = place(owner)!;
    if (at.list === "skills" && item[field].length === 0) add(items, "skills", at.index);
  }
  for (const [list, indices] of items) {
    const kept = (valueAt(resume, list) as unknown[]).filter((_, i) => !indices.has(i));
    if (list.startsWith("extras.")) resume.extras[list.slice("extras.".length) as (typeof EXTRA_TYPES)[number]] = kept as never;
    else resume[list as (typeof SECTIONS)[number]] = kept as never;
  }

  const listed = new Set(resume.skills.flatMap((group) => group.items.map(normalise)));
  resume.inferences = resume.inferences.filter((inference) => {
    const skill = normalise(inference.skill);
    return !skills.has(skill) || listed.has(skill);
  });
  return resume;
}
