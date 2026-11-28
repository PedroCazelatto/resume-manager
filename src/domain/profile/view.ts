import { parseFrontmatter } from "../shared/markdown/frontmatter";
import type { AssembleProfileResult, Profile } from "./profile";
import type { ProfileFile, ProfileFileError } from "./validate";

// What the read-only profile page shows (F58): every file of the profile, per section, with its
// frontmatter fields as labelled values in the file's order, unknown fields included (Art. IV.7),
// and its body as plain text. Nothing here writes anything.

/** A field's value as the page shows it. */
export type ValueView =
  | { kind: "text"; text: string }
  | { kind: "link"; href: string }
  | { kind: "list"; items: ValueView[] }
  | { kind: "group"; fields: FieldView[] };

export interface FieldView {
  label: string;
  value: ValueView;
}

export interface FileView {
  path: string;
  /** The item's name, as the resume's Sources list names it; absent for the one-file sections. */
  name?: string;
  fields: FieldView[];
  /** The body without its surrounding blank lines; "" when the file has none. */
  text: string;
}

export interface SectionView {
  title: string;
  files: FileView[];
}

export interface ProfileView {
  /** The person's name from personal.md. */
  name: string;
  sections: SectionView[];
}

/** The page of a loaded profile: its files, or its problems with the folder name as heading (Art. IV.6). */
export type ProfilePage = { ok: true; view: ProfileView } | { ok: false; heading: string; errors: ProfileFileError[] };

export function profilePage(slug: string, loaded: AssembleProfileResult): ProfilePage {
  return loaded.ok ? { ok: true, view: profileView(loaded.profile) } : { ok: false, heading: slug, errors: loaded.errors };
}

/** Every file of a valid profile, in the sections of Art. IV.3, each in file-name order. */
export function profileView(profile: Profile): ProfileView {
  const one = (title: string, file: ProfileFile): SectionView => ({ title, files: [fileView(file)] });
  const many = (title: string, files: ProfileFile[]): SectionView => ({
    title,
    files: [...files].sort((a, b) => a.file.localeCompare(b.file)).map((file) => ({ ...fileView(file), name: itemName(file) })),
  });
  return {
    name: profile.personal.data.name,
    sections: [
      one("Personal", profile.personal),
      one("Summary", profile.summary),
      one("Skills", profile.skills),
      one("Languages", profile.languages),
      many("Experience", profile.experience),
      many("Education", profile.education),
      many("Projects", profile.projects),
      many("Certifications", profile.certifications),
      many("Extras", profile.extras),
    ],
  };
}

/** A key made readable: underscores become spaces, and the first letter a capital. */
export function fieldLabel(key: string): string {
  const words = key.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A file's fields in its own order, read again from its source, and its body (Art. IV.7). */
function fileView(file: ProfileFile): Omit<FileView, "name"> {
  // The file is valid, so its frontmatter parses; the schema's data would put known fields first.
  const parsed = parseFrontmatter(file.source);
  const data = parsed.ok ? parsed.data : {};
  return { path: file.file, fields: fieldViews(data), text: plainText(file.body) };
}

function fieldViews(data: Record<string, unknown>): FieldView[] {
  return Object.entries(data).map(([key, value]) => ({ label: fieldLabel(key), value: valueView(value) }));
}

function valueView(value: unknown): ValueView {
  if (Array.isArray(value)) return { kind: "list", items: value.map(valueView) };
  if (value !== null && typeof value === "object") return { kind: "group", fields: fieldViews(value as Record<string, unknown>) };
  const text = value === null || value === undefined ? "" : String(value);
  return /^https?:\/\//.test(text) ? { kind: "link", href: text } : { kind: "text", text };
}

/** The body as written, without the blank lines around it. */
function plainText(body: string): string {
  return body.replace(/^(?:[ \t]*\r?\n)+/, "").trimEnd();
}

/** The item's name as the resume's Sources list gives it, without its section (F18). */
function itemName(file: ProfileFile): string | undefined {
  switch (file.kind) {
    case "experience":
      return `${file.data.role} · ${file.data.company}`;
    case "education":
      return `${file.data.degree} · ${file.data.institution}`;
    case "project":
    case "certification":
      return file.data.name;
    case "extra":
      return file.data.title;
    default:
      return undefined;
  }
}
