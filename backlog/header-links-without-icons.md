---
title: Header links without icons
id: F74
version: next version
priority: P2
reported: 2026-12-09
---

## Problem

Tested on 2026-12-09: the icons before the links at the top of the resume (F70, decision 47) don't look good. The user wants them removed.

## Behaviour

- The links in the resume's header have no icon: no LinkedIn, GitHub or generic link icon.
- Everything else of F70 stays: each link is a real link (`<a href>`), clickable in the preview and in the PDF, opening in a new tab from the preview; its text is the host and path, without the scheme, a leading `www.` or a trailing `/` (`linkedin.com/in/name`); the links keep the header line's colour without an underline, on their own line, separated by ` | `.

## Acceptance criteria

- [ ] `templates/ireland.html` has no `<svg>` and no icon choice in its header; the Phosphor credit comment goes too. The user reviewed the template change before it was committed (Art. VII.5).
- [ ] The `linkKind` and `eq` helpers are removed from `renderResume` (`src/domain/resume/render.ts`), with `linkKind` and its tests in `src/domain/resume/links.ts` and `links.test.ts`, if nothing else uses them. `linkText` stays.
- [ ] The render tests in `src/domain/resume/render.test.ts` check the header line without icons: `<a href>` with the shortened text, ` | ` between links, escaped URL and text (Art. V.9), and no links line when there are none.
- [ ] The preview's iframe keeps `allow-popups allow-popups-to-escape-sandbox` (`src/components/resume-preview.tsx`).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): decision 47 is rewritten without the icons, this task's decisions move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Art. VII.5: the user asked for this template change on 2026-12-09 and reviews it before it is committed.
- The CSS rule for `header svg` in the template goes; `header a { color: inherit; text-decoration: none; }` stays.
- `layoutForModel` (`src/use-cases/prompts/tailor-resume.ts`) keeps stripping `<svg>` elements and Handlebars comments: harmless without icons, and it keeps any later icon out of the prompt.
- Don't run the app; the user checks it (Art. IX.7).

## Depends on

Nothing.

## Decisions

- Decided 2026-12-09 (the user): remove the icons; the links stay clickable with the short text.
