---
title: The resume page in one column, with the PDF in place
id: F71
version: next version
priority: P3
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07: a resume's page (`src/app/applications/[id]/page.tsx`) has two columns on wide screens. The editor and the preview sit on the left; on the right are Verification, a Sources list, the fit/gap analysis and a collapsed "Job posting". "View PDF" opens a separate printable page in a new tab (`/applications/<id>/pdf`). The user wants one column, read from the newest step's output to the oldest, with the PDF shown in place of the rest when asked for.

## Behaviour

**Layout.**

- One column, at most as wide as today's printable page (`max-w-4xl`), so the A4 preview fits. A resume without content yet uses the same column.
- From the top: the page's heading (the job's heading, then location · language, as now), the status card (the top area of F55: state, steps, actions), then one of two views: **details** (the default) or **PDF**.

**Details view: the steps' outputs, newest first.**

1. **Verification:** the card of F67 and F68, with its button and its "Fixed by the model" section.
2. **Fit/gap analysis:** as now.
3. **Job posting:** a card headed "Job posting" with the posting's text always shown, no longer collapsible.

- There is no Sources card. Instead, each problem in the Verification card has an 'i' after its line ("In the resume:"), the same toggletip as the fit/gap rows (`SourcesTooltip`, decision 38). It lists the profile files that line cites: its item's `sources`, or `summary_sources` for the summary. A line that cites none (a skill, a contact field), or one the resume no longer has, shows no 'i'.
- A resume whose generation hasn't finished shows the details view only, with what it has (the analysis once saved, and the posting), as now.

**PDF view.**

- The status card's "View PDF" (always offered for a done resume, F66) switches the area under the status card to the PDF view. The button then reads "Back to details" and switches back. "Regenerate" stays beside it (decision 41).
- The PDF view holds, from the top: "Print / Save as PDF" (never disabled, F66), the collapsed "Edit the resume" editor as now, and the preview with its page count and warning (F20). No print dialog opens by itself; "Print / Save as PDF" opens it.
- Switching views keeps unsaved edits in the editor: the hidden view stays mounted. The view is not in the URL, so a reload shows the details view.

**Removed.**

- The printable page `/applications/<id>/pdf` and its component `src/components/printable-resume.tsx`. Nothing links to them any more.
- The `SourceList` component. `SourceFiles` and `CitedFiles` in `src/components/source-list.tsx` stay for the home page's implied skills (F63, decision 31); move them to a file named for what they are if the old name no longer fits.

## Acceptance criteria

- [ ] The page is one column with the order above. Verification, fit/gap and posting are in that order, the posting always open, and there is no Sources card.
- [ ] Each verification problem whose line cites files has an 'i' listing them. The pure helper that finds a failure's sources from its `where` and the resume lives in the domain, with unit tests: an item's bullet uses the item's sources, `summary` uses `summary_sources`, skills and contact fields have none, and a path the resume no longer has has none.
- [ ] "View PDF" ↔ "Back to details" switches the views in place without a new tab; unsaved edits survive switching.
- [ ] `/applications/<id>/pdf`, `PrintableResume` and `SourceList` are removed; nothing imports them; the home page's implied skills still open their source files.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2). Decisions 21 ("'View PDF' opens the printable page in a new tab"), 22, 31 (the Sources list), 38 and 42 (the PDF page's title) are updated, and this task's decisions move to `decisions.md`. Links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Files: `src/app/applications/[id]/page.tsx`, `src/components/resume-top.tsx` (its `view-pdf` action becomes a switch, not a link), `src/components/resume-editor.tsx`, `src/components/verification-view.tsx`, `src/components/source-list.tsx`, `src/components/sources-tooltip.tsx` (its comment says "fit/gap requirement"; it now serves verification problems too), `src/app/titles.ts` if the PDF page's title goes.
- The status card and the views are separate components, so the view's state is shared through a small client context on the page.
- Art. II.4: each line's sources stay in `resume.md`; the UI shows them where a line has a problem.
- Art. V.9: the preview and the PDF are the same HTML; printing goes through the browser's print dialog.
- Art. V.3: the helper is pure and in the domain; the page stays thin.
- Use the modern-web-guidance skill for the HTML/CSS details.
- Don't run the app; the user checks it (Art. IX.7).

## Depends on

- F66 (Print the PDF whatever verification found): "View PDF" is always offered for a done resume.
- F67 (Review findings must quote what they flag) and F68 (The model fixes verification problems, then verifies again): the Verification card this page puts on top. Build them first, so the card is moved once.

## Decisions

- Decided 2026-12-07 (the user): one column, the older steps' outputs at the bottom: Verification on top, then the fit/gap analysis, then the job posting, which isn't collapsible. No Sources section: an 'i' icon shows the sources where needed. "View PDF" sits on the status card beside "Regenerate"; it shows the PDF in place of everything else, and the button then reads "Back to details".
- Decided 2026-12-07 (the user): the 'i' goes on each verification problem, listing the files its line cites.
- Decided 2026-12-07 (the user): "Edit the resume" goes in the PDF view, collapsed above the preview, as now.
- Decided 2026-12-07: the view isn't kept in the URL (a reload shows details); switching keeps unsaved edits; no print dialog opens by itself; the printable page in a new tab is removed.
