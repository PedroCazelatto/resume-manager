import { cp } from "node:fs/promises";
import path from "node:path";

// The fictional profile the tests use (Art. III.5), copied into a scratch folder. Its own
// applications/ folder holds what dev runs left there, which is gitignored, so it is never copied;
// the tests' applications come from test-fixtures/applications/, which is committed.

const EXAMPLE = path.resolve("example-profiles", "jane-doe");
const FIXTURES = path.resolve("test-fixtures", "applications");

/**
 * Copies the example profile `jane-doe` to `destination`, without its applications. With
 * `applications`, the committed fictional applications go into it.
 */
export async function copyExampleProfile(destination: string, { applications = false } = {}): Promise<void> {
  await cp(EXAMPLE, destination, {
    recursive: true,
    filter: (source) => path.relative(EXAMPLE, source).split(path.sep)[0] !== "applications",
  });
  if (applications) await cp(FIXTURES, path.join(destination, "applications"), { recursive: true });
}
