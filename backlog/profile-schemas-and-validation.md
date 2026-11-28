---
title: Profile schemas and validation
id: F01
version: implemented
---

## What it does

- Every profile file's frontmatter is checked against a schema each time it is read.
- A file with a problem is listed on the home page with its path and the reason (`personal.md` — `email: is required`), and generation is blocked until the profile is valid.
- A file outside the layout, a missing required file (`personal.md`, `summary.md`, `skills.md`, `languages.md`) and a symlink are all reported as problems.
- Fields the app doesn't know are kept.

## Where it lives

- `src/domain/profile/schemas.ts`: one Zod schema per file kind.
- `src/domain/profile/validate.ts`: maps a path to its kind and parses one file.
- `src/domain/profile/profile.ts`: `assembleProfile` validates a whole profile; `listProfileFiles` returns its files in path order.
- `src/domain/shared/markdown/frontmatter.ts`, `src/domain/shared/markdown/validate.ts`: frontmatter parsing and readable problem messages.
- `src/adapters/fs/profile-repository.ts`: `loadProfile` reads the folder.
- `src/components/file-problems.tsx`: the problems box.

## Tests

- `src/domain/profile/profile.test.ts`, `src/domain/profile/validate.test.ts`, `src/domain/shared/markdown/frontmatter.test.ts`, `src/adapters/fs/profile-repository.test.ts`.

## Rules it follows

- Art. IV.3–IV.7 (layout, naming, fields, validation on read, unknown fields kept).
- Art. III.7 (a profile never reads another profile's files).
