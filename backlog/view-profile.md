---
title: View the selected profile in the app
id: F58
version: implemented
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28: "Add to the backlog a feature to see my profile from the frontend. At first, just viewing, no need to edit yet." Today the profile can only be read in an editor, outside the app.

## What it does

- **"View profile"** is a small text link right under the sidebar's profile picker, above "Add link". It shows while a profile is selected, valid or not, and looks selected while its page is open (`aria-current`, the sidebar's primary colour), as the open resume's card does.
- It opens **`/profile`**, a read-only page of the profile in the `profile` cookie; the URL names no profile (decision 1), and only that profile's files are read (Art. III.7). With no profile selected, the page goes to the home page.
- **The heading** is the person's name from `personal.md`.
- **Nine sections**, each a card, in this order: Personal, Summary, Skills, Languages, Experience, Education, Projects, Certifications, Extras (Art. IV.3). `imports/` and `applications/` aren't shown. A section with no files says "No files."
- **Within a section, files are in file-name order.** Personal, Summary, Skills and Languages head their file with its path; the other sections with the item's name as the Sources list gives it, without the section ("Senior Developer · Acme", "Bachelor of Science · Universidade de São Paulo", a project's or certification's `name`, an extra's `title`), with the path in small text under it.
- **Each file** shows its frontmatter fields as labelled values, in the file's own order, read again from the file rather than from the schema's output, and its body as plain text, its line breaks kept, without the blank lines around it. A file without fields shows no field list (skills.md); one without a body shows no text.
  - Labels: underscores become spaces and the first letter a capital ("Employment type", "Url", "Credential url"). Values are shown as the file has them.
  - Fields the schema doesn't know are shown like the others (Art. IV.7).
  - Lists are bullet lists; a group of fields (`location`, each item of `links` and `languages`) shows its labelled fields indented under its label.
  - Any value starting with `http://` or `https://` is a link that opens in a new tab (`rel="noreferrer"`); the email is plain text.
- **An invalid profile** shows the folder name as the heading and its problems, each file's path and problem, in the same card and words as the home page (Art. IV.6).
- **Nothing on the page writes**: it has no form, field or button.

## Where it lives

- `src/domain/profile/view.ts`: `profilePage(slug, loaded)` (the view, or the problems under the folder name), `profileView(profile)`, `fieldLabel(key)`, and the view's types. Pure.
- `src/app/profile/page.tsx`: reads the selected profile through the composition's `ProfileRepository` (`loadProfile`), with no read use case (decided on F57), inside `<Suspense>`; redirects home with no profile.
- `src/components/profile-view.tsx` (the sections, files, fields and values, on `SectionCard`) and `src/components/view-profile-link.tsx` (the link, a client component for `usePathname`).
- `src/app/sidebar-profile.tsx`: shows the link under the picker while a profile is selected.
- Commit `c8841d8`.

## Tests

- `src/domain/profile/view.test.ts`, on fictional files: the labels; the nine sections in order and the name; an empty section; a file's fields in its order with an unknown field, a group and a list of groups with a link; the body's line breaks without the blank lines around it, and no fields for skills.md; the item names and file-name order of each section; an invalid profile's problems with the file's path under the folder name.
- `src/app/profile/profile-page.test.ts`, on a scratch copy of `example-profiles/jane-doe` read through the filesystem repository (Art. III.5): every file of each section with its name and path; the fields of an experience and a certification in the file's order, a link, the email as text, a file without a body; an unknown field added to a project kept where the file has it; an invalid education file named with its path and problem.
- `npm run typecheck`, `npm run lint`, `npm test` (767 tests in 55 files) and `npm run build` pass.
- Not checked in the running app by the assistant: the user checks the running app (Art. IX.7).

## Rules it follows

- Art. III.4 (nothing of the profile is logged), III.5, III.7, IV.3, IV.6, IV.7, IX.4 (no new dependency: the body is plain text), IX.7.

## Notes

- Decided 2026-11-28 (the user): next version, opened by a "View profile" link under the profile picker ("Next, link under profile").
- Decided 2026-11-28 (the user): each file's fields as labelled values and its body as plain text, per section ("Fields and text, per section"), chosen over the raw files and rendered Markdown.
- Decided 2026-11-28 (the user), before the build: `/profile` with the person's name as its heading ("/profile, the person's name"); a text link under the picker, above "Add link", that looks selected on its page ("Text link, then Add link"); item names with the path under them ("Item name, path under it"); files in file-name order ("By file name"); readable labels with values as written ("Readable labels, values as written"); fields in the file's order, unknown ones unmarked ("File order, unmarked"); groups labelled and indented ("Labelled, indented"); any http(s) value as a link ("Any http(s) value"); an empty section says so, and a file shows only what it has ("Say it's empty"); `url` reads "Url" ("As the rule gives"); no profile selected goes home ("Go to the home page"); no read use case ("Keep as built", asked on F57).
- Decided 2026-11-28 (the user): no browser check by the assistant. "I will test the application myself, you only create and execute tests that doesn't required the application running" (Art. IX.7, amendment 14.0.0). This replaced the check against `npm run dev` on port 3101 agreed before the build, which Next.js 16 had refused while the user's own dev server ran in the same folder.
