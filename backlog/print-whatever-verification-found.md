---
title: Print the PDF whatever verification found
id: F66
version: next version
priority: P1
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07: a resume can't be saved as PDF while any verification failure is open. On the application page, "Print / Save as PDF" is disabled and says "Printing unlocks when: …". The top area hides "View PDF", and the printable page (`/applications/<id>/pdf`) says the resume "can't be printed yet". The run tested had 20 open failures, most of them the model's own mistakes (F67, Review findings must quote what they flag). Dismissing each one just to get a PDF isn't workable. The user wants this button never disabled.

This was the rule of the constitution's Art. VI.7 until 17.0.0, which makes rendering never blocked.

## Behaviour

- A done resume (its generation finished, `draft` or `ready`) always offers "View PDF" in its top area, as its main action, with "Regenerate" after it (decision 21, decision 41). What verification found no longer hides it.
- "Print / Save as PDF" is never disabled: not by open failures, not by a model review that hasn't covered the current content, not by unsaved edits, not while a "Verify again" run waits or works. It prints what the preview shows.
- The line "Printing unlocks when: …" is removed.
- The printable page `/applications/<id>/pdf` shows the resume whatever verification found. Its "can't be printed yet" message is removed. (F71, The resume page in one column, with the PDF in place, later replaces this page with a view inside the application page.)
- Nothing else changes. A resume stays `draft` until the model review covers its current content and every failure is fixed or dismissed (Art. II.5); the top area shows that state. A pending implied skill is still left out of the PDF (Art. II.3).

## Acceptance criteria

- [ ] A finished `draft` resume with open failures, or with a review that isn't current, has "view-pdf" among its card's actions, as its main action (test in `src/domain/job-application/resume-list.test.ts`).
- [ ] A resume whose files have problems ("has problems") still has no "View PDF"; its page names the files (unchanged).
- [ ] `printBlockers` (`src/domain/resume/print.ts`), its tests and every use of it are removed: `ApplicationSummary.printBlockers` in `src/domain/job-application/summary.ts`, the condition in `src/domain/job-application/resume-list.ts`, the `blockers` prop of `src/components/resume-editor.tsx`, and both pages under `src/app/applications/[id]/`.
- [ ] Comments that cite the old rule (Art. VI.7 blocking, F24's "Print stays disabled") are updated.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2). Decision 21 ("'View PDF' for a finished resume once it can be printed (decision 38)") and decision 38 ("'View PDF' shows only once the resume can be printed…; the editor's disabled 'Print / Save as PDF' says why") are rewritten to say the PDF is always available. Links to this file become plain text, the file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Constitution 17.0.0 (Art. VI.7, II.5) must be committed before this is built (Art. X.4). It is waiting for the user's review.
- Layers: the card's actions are derived in the domain (`src/domain/job-application/resume-list.ts`); the editor and the pages are UI (Art. V.3).
- Art. V.9: the preview and the PDF stay the same HTML.
- Don't run the app; the user checks it (Art. IX.7).

## Depends on

- Constitution 17.0.0 committed.

## Decisions

- Decided 2026-12-07 (the user): "This button should never be disabled", whatever verification found.
- Decided 2026-12-07: no extra note beside the button. The top area already shows `draft`, and the Verification card lists the open failures.
