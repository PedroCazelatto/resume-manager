---
title: View the selected profile in the app
id: F58
version: next version
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28: "Add to the backlog a feature to see my profile from the frontend. At first, just viewing, no need to edit yet." Today the profile can only be read in an editor, outside the app.

## Behaviour

- **"View profile"** is a link under the sidebar's profile picker ([sidebar-resume-list](sidebar-resume-list.md)). It is shown while a profile is selected.
- It opens a **read-only page** of the selected profile on the main screen. The profile is the one in the `profile` cookie, never one named in the URL (decision 1), and only its own files are read (Art. III.7).
- **The page shows every file of the profile, grouped as the files are:** Personal, Summary, Skills, Languages, Experience, Education, Projects, Certifications, Extras (Art. IV.3). `imports/` and `applications/` are not shown.
- **Each file** shows its frontmatter fields as labelled values (lists as lists, links as links that open in a new tab) and its body as plain text, with its line breaks kept. Fields the schema doesn't know are shown too, since the file keeps them (Art. IV.7).
- **An invalid profile** shows its problems (each file's path and problem, Art. IV.6), as the home page does, instead of the files.
- **Nothing can be edited here**: no field, button or form changes a file. Editing is [profile-editor](profile-editor.md), in the future version.

## Acceptance criteria

- [ ] "View profile" sits under the profile picker while a profile is selected, and opens the page.
- [ ] The page shows every file of the selected profile in the sections above, each with its fields as labelled values and its body as plain text; unknown fields are shown.
- [ ] An invalid profile shows its problems with each file's path.
- [ ] No other profile's file is read, and the URL names no profile (Art. III.7, decision 1).
- [ ] The page writes nothing.
- [ ] Tests cover, with `example-profiles/` only (Art. III.5): what the page gets of each section, an unknown field kept, an invalid file named with its path.
- [ ] The page is checked in a browser against `npm run dev` with `PROFILES_DIR=./example-profiles OLLAMA_THINK=false`, light and dark; screenshots go in a folder outside the repository that the user knows about, and are deleted at the end.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This file says `version: implemented` in the implemented format, `backlog/index.md` lists it under Implemented, and the README mentions the page.

## Technical notes

- Built after [layered-structure](layered-structure.md), in its structure: what the page shows of each file is derived in `src/domain/profile/` (pure), the profile is read through the `ProfileRepository` port (`loadProfile` already validates every file), the use case in `src/use-cases/`, the page in `src/app/` (for example `src/app/profile/page.tsx`), its parts in `src/components/`.
- The body is shown as plain text, not rendered Markdown: no new dependency (Art. IX.4).
- Profile contents never reach the logs (Art. III.4).

## Depends on

- [sidebar-resume-list](sidebar-resume-list.md) (the sidebar it adds the link to), [layered-structure](layered-structure.md) (the structure it is built in), [profile-schemas-and-validation](profile-schemas-and-validation.md) (implemented).

## Rules it follows

- Art. III.4, III.5, III.7, IV.3, IV.6, IV.7, IX.4.

## Notes

- Decided 2026-11-28 (the user): next version, opened by a "View profile" link under the profile picker ("Next, link under profile").
- Decided 2026-11-28 (the user): each file's fields as labelled values and its body as plain text, per section ("Fields and text, per section"), chosen over the raw files and rendered Markdown.
- Not discussed with the user: the page's URL, the order of the fields within a file, and how an empty section reads; the smallest behaviour is to follow the order of the file and to leave an empty section out.
