---
title: Redo a step of a resume, alone or with the steps after it
id: F79
version: next version
reported: 2026-12-18
---

## Problem

When one step of a resume's run gives a poor result (a fit/gap analysis that misreads the posting, a resume that picks the wrong items, a model review that flags nonsense, a fix that loses a good line), the only way to get another try is "Regenerate", which writes everything again from the analysis. The user wants to make the model redo just that step, or that step and every step after it, keeping the earlier version archived.

## Behaviour

### The buttons

- **"Redo"** makes the model redo that step alone. The steps after it keep their saved output, even though it was made from the old version.
- **"Restart from here"** redoes that step and every step after it.
- Both start at once, with no confirmation and no note for the model, and wait their turn in the run queue like any run (decision 2). The top area follows the run, with its steps and timings, as for "Regenerate".
- Every redo works from the application's current files and the current profile.

### Where they are

- **The Fit/gap analysis card** gets "Redo" and "Restart from here", once `analysis.md` is saved.
- **A new "Resume" card** sits first in the details view, above the Verification card, once `resume.md` is saved. It lists four rows, with the step names the top area uses. A row shows "✓" before its name when its output is saved, and no time: the timings stay in the top area.

  | Row | ✓ when | Buttons |
  |---|---|---|
  | Writing the tailored resume | `resume.md` exists | Redo, Restart from here |
  | Checking names, dates and numbers against your profile | `verification.md` exists | none: it is plain code, with no model |
  | Reviewing every claim against its sources | `verification.md` has a `review` that is `current` | Redo, Restart from here |
  | Fixing what verification found | `verification.md` has at least one `fixes` entry | Redo, Restart from here, only while `verification.md` has open (not dismissed) failures |

  The "…again" steps of the top area ("Checking names, dates and numbers again", "Reviewing every claim against its sources again") aren't rows of their own: redoing them would do the same as their first row, because a redo works on the current files.
- **The Job posting card** gets no buttons: its text is the user's, and the model wrote none of it.
- **The Verification card** gets no new button: "Verify again" and "Fix and verify again" already make the model redo it.

### What each button does

| Button | Runs | Moved into `archive/<NN>/` |
|---|---|---|
| Fit/gap: Redo | the analysis (steps 2–3), as a run does today, `job.md`'s details included; the resume and its verification stay as they are | `analysis.md` |
| Fit/gap: Restart from here | the analysis, the resume, and its verification and fix (steps 2–5) | `analysis.md`, `resume.md`, `verification.md` |
| Writing: Redo | a new resume from the current analysis, then the code checks, since they run every time `resume.md` is saved (Art. II.5); the model review isn't current, so the resume is `draft` and the Verification card offers "Verify again" | `resume.md`, `verification.md` |
| Writing: Restart from here | a new resume, then its verification and fix, as a new run does (steps 4–5) | `resume.md`, `verification.md` |
| Review: Redo | the code checks and the model review of the current resume, with no fix | `verification.md` |
| Review: Restart from here | the code checks, the model review, and the fix with both checks again when they find failures, as "Verify again" does | `verification.md` |
| Fix: Redo | the model's fix of the open failures, then the code checks, since `resume.md` was saved; the model review isn't current | `resume.md`, `verification.md` |
| Fix: Restart from here | the fix, then both checks again, as "Fix and verify again" does | `resume.md`, `verification.md` |

- **"Regenerate"** in the top area changes: it redoes only the resume and its verification, keeping `analysis.md`, exactly as the Writing row's "Restart from here". It keeps its place, label and availability (decision 41: a done resume, not while a run of it waits or works, nor while one of its files has problems). Redoing everything is the Fit/gap card's "Restart from here".
- **Dismissals and fixes.** A redone review keeps the earlier dismissals and fixes, as "Verify again" does (`withFullVerification` in `src/domain/verification/update.ts`). A redone resume starts with no `verification.md`, so nothing carries over.

### Archiving

- A redo moves the files it replaces into the application's next `archive/<NN>/` (two digits, from `01`, as `nextArchiveFolder` in `src/domain/job-application/folder.ts`), only those files, each with one rename, so nothing is overwritten or deleted (Art. IV.8, Art. VI). One run uses one archive folder.
- The move happens just before the run writes the first of those files, after the model has answered. A redo cancelled or failed before that leaves every file as it was. One cancelled or failed after it is tried again from its first missing step, as today (decision 41).
- The archived versions aren't shown in the app yet: that is F27 (Regenerate the resume with a change request).

### When the buttons can be used

- Not while a run of the application waits or works, nor while one of its files has problems (the page shows the problems instead).
- A button whose redo replaces `resume.md` or `verification.md` (every Resume card button, and the Fit/gap card's "Restart from here") is disabled while the resume editor has unsaved changes, with "Save or discard your changes first.", as the Verification card's button is (decision 38). The Fit/gap card's "Redo" isn't.
- While its run waits or works, the pressed button reads as the Verification card's does while it verifies: disabled, the top area showing the run and its X.

### The run's label

Each redo is a run kind of its own, labelled in the top area and the sidebar card (as "Regenerate" and "Verify again" are, decision 19): "Redo the analysis", "Restart from the analysis", "Redo the resume", "Redo the review", "Restart from the review", "Redo the fix", "Restart from the fix". The Writing row's "Restart from here" is a "Regenerate" run, labelled "Regenerate". A redo's end notifies as a finished resume does (decision 27).

## Acceptance criteria

- [ ] The Fit/gap analysis card shows "Redo" and "Restart from here" once `analysis.md` exists; the Job posting and Verification cards get no new button.
- [ ] The Resume card is first in the details view once `resume.md` exists, with the four rows, their ✓ as the table says, no times, and the buttons as the table says.
- [ ] Each button queues its run, which runs the steps the table says and moves exactly the files it says into the next `archive/<NN>/`, only once the model has answered; the other files are untouched (tested with the model mocked).
- [ ] A redo cancelled during its model call leaves every file as it was, with no new `archive/<NN>/`.
- [ ] Two redos leave `archive/01/` and `archive/02/`, each with only the files its redo replaced.
- [ ] "Regenerate" keeps `analysis.md` and archives `resume.md` and `verification.md`.
- [ ] A redone review keeps the earlier dismissals and fixes.
- [ ] Writing: Redo and Fix: Redo leave the resume `draft`, with the code checks run and the model review not current.
- [ ] The buttons are refused (409) while a run of the application waits or works, and the Fix row's buttons while no failure is open; another profile's application can't be redone (Art. III.7).
- [ ] The buttons that replace `resume.md` or `verification.md` are disabled with "Save or discard your changes first." while the editor has unsaved changes.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks. Also: decision 41 (Regenerate) says it now keeps the analysis, decision 22 (a resume's page) lists the Resume card, and the README's "Regenerate" line matches (the README needs the user's review before it is committed, Art. XI.5).

## Technical notes

- **Layers (Art. V.3).** The run kinds go in `RunKind` (`src/domain/run/queue.ts`); a run's input says which step it redoes and whether the steps after it follow. `createExecuteRun` (`src/use-cases/runs/execute.ts`) runs them; `runApplication` (`src/use-cases/pipeline/run.ts`) and `verifyAndFix` (`src/use-cases/pipeline/verify.ts`) are split so a single step (the analysis, the tailoring, one verification without a fix, one fix followed by the code checks) can run alone. The operations go in `src/use-cases/runs/operations.ts`, beside `regenerateApplication`, with the same checks (valid profile, known application, no file problems, not busy).
- **Archiving.** `ProfileRepository.archiveApplicationFiles` (`src/ports/profile-repository.ts`, `src/adapters/fs/profile-repository.ts`) takes the files to move, instead of always the three. The run reads the files it needs, calls the model, then moves the replaced files and writes the new ones. "Regenerate" moves to the same timing: today it archives when its turn comes.
- **Routes.** One route under `src/app/api/applications/[id]/` for the redo buttons, taking the step and whether the steps after it follow, answering 202 with `{ runId }`, 404 for an unknown application and 409 while it can't be redone, through `src/app/run.ts` like `regenerate/route.ts`.
- **UI.** The Resume card is a new component in `src/components/`, built with `SectionCard`; the Fit/gap card's buttons go in `src/components/analysis-view.tsx`. Both reuse the Verification card's button pattern (`src/components/verify-button.tsx`: `enqueueRun`, `useResumeList`, `useResumePage().dirty`). The step names come from `src/components/use-run.tsx`; the new run kinds' labels go where "Regenerate" is labelled (`src/components/resume-top.tsx`). Icons, if any, through the app's icon component (decision 10). The page is `src/app/applications/[id]/page.tsx`.
- **Rules.** Art. II.5 (the code checks run every time `resume.md` is saved; the resume stays `draft` until the review covers it), Art. IV.3 and IV.8 (`archive/<NN>/`, nothing overwritten or deleted), Art. VI (redoing a step; "Regenerate" keeps the analysis), Art. V.8 (progress per step), Art. III.7 (the selected profile only), Art. IX.2 (the model mocked in tests), Art. IX.7 (the user checks the running app).

## Depends on

- Constitution 18.0.0 (Art. IV.3: `archive/<NN>/` holds the files a redo replaced; Art. VI: a step may be redone alone or with the steps after it, and regenerating runs steps 4 and 5 again, keeping the analysis).
- F64 (Regenerate a done resume from the current profile), built: the `regenerate` run kind, `archiveApplicationFiles` and `nextArchiveFolder`.
- F68 (The model fixes verification problems, then verifies again), built: the fix step and the Verification card's button.

## Decisions

- Decided 2026-12-18 (the user): "We must add a new button on each section of the application page to make the model redo it. It can also have a second button on its side to restart the application from there. Keep the old version archived."
- Decided 2026-12-18 (the user): the buttons go on the Fit/gap analysis card and on each step of the run's list, in a new Resume card with the steps and their buttons; the timings stay in the top status card.
- Decided 2026-12-18 (the user): the Verification card gets no new button ("Verify again" already redoes it).
- Decided 2026-12-18 (the user): "The 'Regenerate' button should just redo the last steps, not everything": it redoes the resume and its verification, keeping the analysis.
- Decided 2026-12-18 (the user): a step's redo works on the application's current files, so the card has one row per kind of step, without the "…again" rows.
- Decided 2026-12-18 (the user): the code-check row has no buttons.
- Decided 2026-12-18 (the user): the Resume card sits above the Verification card, and each row shows ✓ when its output is saved.
- Chosen 2026-12-18, following existing patterns: the labels "Redo" and "Restart from here" (the user's words); no confirmation and no note (as "Regenerate", decision 41); the Job posting card has no buttons; a redone review keeps dismissals and fixes (as "Verify again"); the Fit/gap "Redo" updates `job.md`'s details as the analysis step does; the files are archived only once the model has answered, so a cancelled redo changes nothing; the Fix row's buttons only while failures are open (as "Fix and verify again", decision 38).
