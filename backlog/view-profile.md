---
title: View the selected profile in the app
id: F58
version: next version
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28: "Add to the backlog a feature to see my profile from the frontend. At first, just viewing, no need to edit yet." Today the profile can only be read in an editor, outside the app.

## Behaviour

- **"View profile"** is a small text link right under the sidebar's profile picker, above "Add link" ([sidebar-resume-list](sidebar-resume-list.md)). It is shown while a profile is selected, valid or not, and looks selected while its page is open, as the open resume's card does.
- It opens a **read-only page** of the selected profile on the main screen, at `/profile`. The profile is the one in the `profile` cookie, never one named in the URL (decision 1), and only its own files are read (Art. III.7). With no profile selected (no cookie, or no profiles), `/profile` goes to the home page.
- **The page's heading** is the person's name from `personal.md`; when the profile is invalid, its folder name.
- **The page shows every file of the profile, grouped as the files are:** Personal, Summary, Skills, Languages, Experience, Education, Projects, Certifications, Extras (Art. IV.3), in that order. `imports/` and `applications/` are not shown. A section with no files shows its heading and "No files."
- **Within a section, files are in file-name order** (path order), as the app lists files elsewhere.
- **Each file's heading:** in Personal, Summary, Skills and Languages, which hold one file each, the file's path only. In the other sections, the item's name as the resume page's Sources list names it, without the section: "role · company" for Experience, "degree · institution" for Education, `name` for Projects and Certifications, `title` for Extras; the path in small text under it.
- **Each file** shows its frontmatter fields as labelled values, in the file's order, and its body as plain text, with its line breaks kept. A file shows only what it has: no field list when it has no fields (skills.md), no text when it has no body.
  - **Labels** are the keys made readable: underscores become spaces and the first letter is a capital (`employment_type` → "Employment type", `url` → "Url", `credential_url` → "Credential url"). **Values** are shown as the file has them (`2023-01`, `present`).
  - **Fields the schema doesn't know** are shown too, like the others and unmarked, since the file keeps them (Art. IV.7).
  - **Lists** are lists. **Groups** of fields (`location`, each of `links` and `languages`) show their own labelled fields indented under their label; a list of groups is a list whose items show their labelled fields.
  - **Links:** any value starting with `http://` or `https://` is a link that opens in a new tab. The email is plain text.
- **An invalid profile** shows its problems (each file's path and problem, Art. IV.6), as the home page does, instead of the files.
- **Nothing can be edited here**: no field, button or form changes a file. Editing is [profile-editor](profile-editor.md), in the future version.

## Acceptance criteria

- [ ] "View profile" sits under the profile picker, above "Add link", while a profile is selected, looks selected on its page, and opens `/profile`.
- [ ] The page shows every file of the selected profile in the sections above, in file-name order, each headed as above, with its fields as labelled values in the file's order and its body as plain text; unknown fields, lists, groups and links are shown as above; an empty section says "No files.".
- [ ] With no profile selected, `/profile` goes to the home page.
- [ ] An invalid profile shows its problems with each file's path.
- [ ] No other profile's file is read, and the URL names no profile (Art. III.7, decision 1).
- [ ] The page writes nothing.
- [ ] Tests cover, with `example-profiles/` only (Art. III.5): what the page gets of each section, an unknown field kept, an invalid file named with its path.
- [ ] The page is checked in a browser against `npm run dev -- -p 3101` with `PROFILES_DIR=./example-profiles OLLAMA_THINK=false` on the command line (the user's own server keeps port 3000), light and dark; screenshots go in the repository's `scratch/f58/` (gitignored), and are deleted at the end.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This file says `version: implemented` in the implemented format, `backlog/index.md` lists it under Implemented, and the README mentions the page.

## Technical notes

- Built after [layered-structure](layered-structure.md), in its structure: what the page shows of each file is derived in `src/domain/profile/` (pure); the page, `src/app/profile/page.tsx`, reads the profile through the composition's `ProfileRepository` (`loadProfile` already validates every file), with no read use case in between, as the other pages that only show data do (the user, 2026-11-28, on F57); its parts are in `src/components/`.
- The body is shown as plain text, not rendered Markdown: no new dependency (Art. IX.4).
- Profile contents never reach the logs (Art. III.4).

## Depends on

- [sidebar-resume-list](sidebar-resume-list.md) (the sidebar it adds the link to), [layered-structure](layered-structure.md) (the structure it is built in), [profile-schemas-and-validation](profile-schemas-and-validation.md) (implemented).

## Rules it follows

- Art. III.4, III.5, III.7, IV.3, IV.6, IV.7, IX.4.

## Notes

- Decided 2026-11-28 (the user): next version, opened by a "View profile" link under the profile picker ("Next, link under profile").
- Decided 2026-11-28 (the user): each file's fields as labelled values and its body as plain text, per section ("Fields and text, per section"), chosen over the raw files and rendered Markdown.
- Decided 2026-11-28 (the user), before the build: `/profile` with the person's name as its heading ("/profile, the person's name"); a text link under the picker, above "Add link", that looks selected on its page ("Text link, then Add link"); item names with the path under them ("Item name, path under it"); files in file-name order ("By file name"); readable labels with values as written ("Readable labels, values as written"); fields in the file's order, unknown ones unmarked ("File order, unmarked"); groups labelled and indented ("Labelled, indented"); any http(s) value as a link ("Any http(s) value"); an empty section says so, and a file shows only what it has ("Say it's empty"); `url` reads "Url" ("As the rule gives"); no profile selected goes home ("Go to the home page"); the browser check on port 3101 with screenshots in `scratch/f58/` ("Port 3101, scratch/"); no read use case ("Keep as built", asked on F57).
