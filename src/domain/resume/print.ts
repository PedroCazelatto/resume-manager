import type { Verification } from "../verification/schema";

/**
 * Why a resume can't be printed yet, in the user's words, or nothing once it can (Art. VI.7,
 * F24): a failed check that isn't fixed or dismissed, or a model review that hasn't covered the
 * current content. A pending implied skill doesn't hold it back: it is left out of the PDF
 * (Art. II.3, F63). The application page's "Print / Save as PDF" and the sidebar's "View PDF"
 * read the same list (F22, F55).
 */
export function printBlockers(verification: Verification | null): string[] {
  const open = verification?.failures.filter((f) => !f.dismissed).length ?? 0;
  return [
    ...(open > 0 ? [`${open} failed check${open === 1 ? " is" : "s are"} fixed or dismissed`] : []),
    ...(verification?.review?.current ? [] : ["the model review has run on the current content"]),
  ];
}
