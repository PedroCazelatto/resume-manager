---
title: Clickable header links with LinkedIn and GitHub icons
id: F70
version: next version
priority: P2
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07: the links at the top of the resume (`contact.links`, e.g. LinkedIn and GitHub) are printed as plain text, full URLs with `https://` and `www.`. They can't be clicked in the PDF, and they look raw.

The Ireland template prints them with `{{#each contact.links}}{{url}}{{#unless @last}} | {{/unless}}{{/each}}` (`templates/ireland.html`).

## Behaviour

- Each link in the resume's header is a real link (`<a href="…">`), clickable in the app's preview and in the PDF saved through the print dialog.
- Its visible text is the URL without its scheme (`https://`, `http://`), a leading `www.`, and a trailing `/`. For example, `https://www.linkedin.com/in/jane-doe/` reads `linkedin.com/in/jane-doe`.
- An icon goes before each link: the LinkedIn logo for a `linkedin.com` link, the GitHub logo for a `github.com` link (each with or without `www.`), and a generic link icon for any other link. The icon is chosen by the link's host, not its label.
- The icons are inline SVG in the template, because the app loads no remote fonts or scripts (Art. III.2). They are Phosphor's `LinkedinLogo`, `GithubLogo` and `Link` (MIT, the app's icon set, decision 10), in `currentColor`, sized to the text, with `aria-hidden="true"`.
- Look: the links keep the header line's text colour and are not underlined, so the header looks as it does now apart from the icons and the shorter text. The user reviews the template's look before it is committed (Art. VII.5).
- In the app's preview, clicking a link opens it in a new tab (`target="_blank" rel="noopener noreferrer"`), never inside the preview.
- The links stay on their own line, as the template's rules say. The separator stays ` | `.

## Acceptance criteria

- [ ] The template renders each header link as `<a href>` with the icon and the shortened text above (render tests in `src/domain/resume/render.test.ts`, with a LinkedIn, a GitHub and another link; the example profile has only a portfolio link, so the tests add the others).
- [ ] The URL and the text stay HTML-escaped (Art. V.9); `contact.links[].url` is already limited to http(s) by the resume schema.
- [ ] The shortening and the host check are pure helpers registered by `renderResume` (`src/domain/resume/render.ts`), with unit tests: scheme, `www.` and trailing `/` removed; the host matched exactly or as `www.<host>`, so `notlinkedin.com` gets the generic icon.
- [ ] The preview's iframe (`src/components/resume-preview.tsx`, today `sandbox="allow-same-origin allow-modals"`) lets a link open a new tab (`allow-popups allow-popups-to-escape-sandbox`).
- [ ] The preview and the PDF are the same HTML (Art. V.9).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass (Art. IX).
- [ ] The user reviewed the template change before it was committed (Art. VII.5).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Art. VII.5: the user asked for this template change on 2026-12-07 and reviews it before it is committed.
- Art. VII.1: the template owns the layout, so the three SVGs live in `templates/ireland.html`. The code only gives the template two helpers: the link's text, and its kind (`linkedin`, `github` or `other`), plus a comparison helper if the template needs one to pick the SVG. Handlebars has no built-in equality helper.
- Chromium keeps `<a href>` links clickable when it prints to PDF.
- Art. III.2: no remote icon font or image.
- Don't run the app; the user checks it (Art. IX.7).

## Depends on

Nothing.

## Decisions

- Decided 2026-12-07 (the user): links clickable and beautified, with the LinkedIn and GitHub icons, and without `https://`.
- Decided 2026-12-07 (the user): the text is the host and path (`linkedin.com/in/name`), without the scheme, `www.` or a trailing `/`; any other link gets a generic link icon.
