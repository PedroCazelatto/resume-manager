---
title: Turn fetching off, and start a resume from a posting's text
id: F61
version: next version
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28: "Remember the idea of commenting out some features? Lets comment out the fetch feature, and develop just the resume maker starting from one job posting text. Fetching is too big for an MVP product."

Today a resume starts mostly from a link, which the app fetches (the sidebar's "Add link"), and the posting's text is pasted only when a link can't be fetched (the home page's "Paste a posting" box, decision 11).

## Behaviour

- **Fetching is off in the UI.** Nothing in the app adds a link to be fetched, so no posting is fetched. The sidebar's "Add link" button and its dialog go.
- **"New resume"** takes their place in the sidebar: a button under the profile picker and "View profile", shown, as "Add link" was, only while the selected profile is valid. It opens a dialog with the posting box: the posting's text and its link, both required, and "Generate resume".
  - The box keeps the fields, checks and wording of the home page's box today (F55), including one application per link (decision 14): a link whose application failed or was cancelled and has no text gets the text and starts again; a link whose application already has its text, or that is waiting, running or finished, is refused, with why.
  - The dialog's title is "New resume", with the line "Paste the job posting's text, with its link."; the button reads "New resume" with the plus icon, as "Add link" did. Each opening starts with empty fields and no message.
  - After "Generate resume", the dialog stays open: when the resume is queued, it empties its fields and says "Added to the list of resumes."; when it is refused, it keeps the fields and says why. The new resume's card appears in the sidebar's list.
- **The home page's box goes.** The home page shows the profile's state, its problems and the template's state.
- **The queue stays.** A posting pasted while a run works waits its turn (decision 2).
- **An application without its posting's text** (from an Indeed link or a failed fetch, before this task) offers "Paste the text" only, on its card's top area and on its page, and no "Try again", which would fetch its link. Once its text is pasted, it runs.
- **The code stays.** The fetcher (`src/adapters/http/job-fetcher.ts`, the `JobFetcher` port), the run registry's fetch queue, `enqueueLinks`, `POST /api/applications` with `links`, `src/components/add-link-dialog.tsx` and their tests are unchanged and pass; nothing in the UI reaches them.

## Acceptance criteria

- [ ] The sidebar has "New resume", not "Add link", under the picker and "View profile", only for a valid profile.
- [ ] "New resume" opens the posting box in a dialog: it stays open after "Generate resume", empties its fields and says "Added to the list of resumes." when the resume is queued, and keeps them with the reason when it's refused.
- [ ] The home page has no posting box.
- [ ] Nothing in the UI adds a link to be fetched; a run never fetches.
- [ ] An application without its posting's text offers "Paste the text" and no "Try again".
- [ ] The fetcher, the fetch queue, `enqueueLinks` and the links route keep their code and their tests, which pass.
- [ ] Tests cover, with `example-profiles/` or fictional data only (Art. III.5): no "Try again" for an application or a run without its text, "Paste the text" still offered, and the box's answers (queued, and each refusal).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass. The user checks the running app (Art. IX.7).
- [ ] This task is marked done as the backlog's rules say (Art. X.2), `backlog/index.md` and `decisions.md` are updated, and the README says resumes start from a posting's text.

## Technical notes

- The sidebar: `src/app/sidebar-profile.tsx` renders the button; the dialog is a new client component in `src/components/`, holding the box's form, which `src/components/paste-posting-box.tsx` has today (that component is the home page's card; its form moves into the dialog, or both use one shared form).
- The box posts to `POST /api/applications` with `posting` and `url`, answered by `enqueuePasted` (`src/app/run.ts`, `src/use-cases/runs/operations.ts`), unchanged.
- The home page: `src/app/page.tsx`.
- "Try again": which actions a card offers is decided in `deriveCard` (`src/domain/job-application/resume-list.ts`), pure and tested. Today it already offers no "Try again" to an Indeed application without text; the rule becomes the same for every application or run without its text.
- Art. IV.5 doesn't change: every `job.md` keeps its `url` and `source`. Art. V.10 (the job fetcher) stays, for the kept code. No new dependency (Art. IX.4); a disabled feature gets no new code (Art. IX.5).

## Depends on

- F55 sidebar resume list (the sidebar, the home page's box, the cards and their actions), F56 disable archive and update (the same way of turning a feature off), F47 and F50 (Indeed links and applications without their text). All implemented.

## Rules it follows

- Art. I.1 (a posting is submitted as a URL or pasted text), III.5, IV.5, IX.4, IX.5, IX.7.

## Notes

- Decided 2026-11-28 (the user), before the build: fetching off in the UI with its code kept ("UI off, code kept"); the posting's text with its link ("Text and its link"); "Add link" becomes "New resume", opening the box in a dialog, and the home page's box goes ("A sidebar button"); the queue stays ("Queue stays"); an application without its text offers "Paste the text" only ("Paste the text only"); the dialog stays open after "Generate resume" ("Stays open"); the future tasks built on links stay in the future version, with a note ("Stay in the future version"); built after the backlog's migration and before F60 ("Docs first, then F61, F60").
- Decided 2026-11-28 (the user), before the build: the dialog's title "New resume" with "Paste the job posting's text, with its link." ("\"New resume\", short line"); each opening starts empty ("Starts empty").
