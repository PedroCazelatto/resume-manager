import { z } from "zod";

// What the browser extension reads from the page the user is on (F45): its address, title and
// visible text, and a description of its visible form fields (filled later by F77). All of it is
// untrusted input, like a posting (Art. II.7). Validated when the app receives it (Art. IV.6's
// spirit: nothing unchecked goes further).

/** The kinds of field the extension describes. A custom drop-down is listed, never filled (F77). */
export const FIELD_KINDS = ["text", "textarea", "select", "radio", "checkbox", "custom-select"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export const pageFieldSchema = z.object({
  /** The number the extension marked the field with, to find it again. */
  id: z.number().int().nonnegative(),
  kind: z.enum(FIELD_KINDS),
  /** The input's own type for a text field: email, tel, url, date, number, … */
  inputType: z.string().max(40).optional(),
  label: z.string().max(1000),
  help: z.string().max(2000).optional(),
  required: z.boolean(),
  /** A drop-down's or a radio group's choices, as the page shows them. */
  options: z.array(z.string().max(1000)).max(1000).optional(),
  /** The field already holds a value: F77 leaves it alone. */
  filled: z.boolean(),
});
export type PageField = z.infer<typeof pageFieldSchema>;

export const pageReadSchema = z.object({
  url: z.string().max(4000),
  title: z.string().max(2000),
  /** The visible text of the page's main area, or of the whole page; no length limit (decision 23). */
  text: z.string(),
  fields: z.array(pageFieldSchema).max(1000),
});
export type PageRead = z.infer<typeof pageReadSchema>;

/** What the model says the page is. */
export const PAGE_KINDS = ["posting", "form", "other"] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

/** A page read sent by the extension, or what is wrong with it. */
export function readPageRead(body: unknown): { page: PageRead } | { error: string } {
  const result = pageReadSchema.safeParse(body);
  if (!result.success) return { error: "The extension sent a page the app can't read." };
  let link: URL;
  try {
    link = new URL(result.data.url);
  } catch {
    return { error: "The page's address isn't a link." };
  }
  if (link.protocol !== "http:" && link.protocol !== "https:") return { error: "Only http and https pages can be used." };
  return { page: result.data };
}
