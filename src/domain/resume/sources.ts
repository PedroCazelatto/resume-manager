import type { SourceFile } from "../profile/profile";

// Where each resume item comes from (Art. II.4, F18). Bullets share their item's sources;
// skills and contact details carry none in resume.md. Each verification problem's 'i' lists the
// files its line cites (`paths.ts`, F71); the home page's implied skills open their files (F63).

/**
 * The current text of every file the items cite, and of no other file; null when the
 * profile no longer has the file. The items are implied skills, or anything that cites files the
 * same way.
 */
export function citedFileTexts(items: { sources: string[] }[], profileFiles: SourceFile[]): Record<string, string | null> {
  const texts = new Map(profileFiles.map(({ file, source }) => [file, source]));
  const cited = new Set(items.flatMap((item) => item.sources));
  return Object.fromEntries([...cited].map((file) => [file, texts.get(file) ?? null]));
}
