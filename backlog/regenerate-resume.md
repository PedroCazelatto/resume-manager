---
title: Regenerate a done resume from the current profile
id: F64
version: next version
reported: 2026-12-05
---

## Problem

The user, on 2026-12-05: "lets just add a 'regenerate' button on resumes that are already done." After the profile changes (an approved implied skill, F63 (Decide implied skills on the home page, once per skill), or an edit by hand), a done resume still reflects the profile as it was.

## Behaviour

- **"Regenerate"** is an action of a done resume (its generation finished, status `draft` or `ready`), in its top area next to "View PDF", which stays the main action. It isn't offered while a run of the resume waits or works, or while one of its files has problems.
- It starts at once, with no change request and no confirmation: nothing is lost, since the current files are archived (Art. VI).
- The run waits its turn in the queue (decision 2), labelled "Regenerate" on its card, as "Try again" and "Verify again" are. When it starts, it moves the current `analysis.md`, `resume.md` and `verification.md` into the application's next `archive/<NN>/` folder (two digits, from `01`), then analyses the posting again, writes and verifies a new resume from the current profile, as a new application's run does after its posting is saved.
- While it waits, the current resume stays as it is; cancelling it then changes nothing. Cancelled or failed after the archiving, the application is listed as cancelled or failed with "Try again", which finishes the generation from its first missing step (F19).
- A finished "Regenerate" notifies as a finished resume does (decision 27).
- The archived versions aren't shown in the app; viewing them is future task F27, which also adds a change request.

## Acceptance criteria

- [ ] A done resume offers "Regenerate"; one with a run waiting or working, or with problems, doesn't.
- [ ] Regenerating twice leaves `archive/01/` and `archive/02/` with the earlier `analysis.md`, `resume.md` and `verification.md`, and new ones in the application folder.
- [ ] Nothing is archived while the run only waits; cancelling it then leaves the resume as it was.
- [ ] A run that fails after the archiving can be tried again and finishes the generation.
- [ ] Tests cover, with `example-profiles/` or fictional data only (Art. III.5) and the model mocked: which cards offer it, the archive's numbering and contents, nothing archived before the run starts, and "Try again" after a failure.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass. The user checks the running app (Art. IX.7).
- [ ] This task is marked done as the backlog's rules say (Art. X.2), and F27's file says what this task already built.

## Technical notes

- Needs constitution 16.0.0 (Art. IV.3, VI) committed first (Art. X.4).
- `ProfileRepository` (`src/ports/profile-repository.ts`, `src/adapters/fs/profile-repository.ts`) gains a method that moves an application's three files into its next `archive/<NN>/`, each with one `rename` (Art. IV.8), only inside the given profile's applications (Art. III.7).
- A run kind `regenerate` (`src/domain/run/queue.ts`), queued by a use case next to "Try again" in `src/use-cases/runs/operations.ts` and its route; the pipeline (`src/use-cases/runs/execute.ts`, `src/use-cases/pipeline/run.ts`) archives when the run starts, then runs from the analysis.
- The action: `CardAction`, `deriveCard` and its order (`src/domain/job-application/resume-list.ts`), and `src/components/resume-top.tsx`.

## Depends on

- F19 try again failed run, F42 run queue, F55 sidebar resume list, F59 step timers. All implemented.

## Rules it follows

- Art. III.7, IV.3, IV.8, VI (regenerating archives first, a change request is optional), IX.2, IX.7; decisions 2, 15, 20, 27.

## Notes

- Decided 2026-12-05 (the user): a "Regenerate" button on done resumes, instead of marking the resumes that could use an approved skill, which waits for the database; it runs straight away, with no change request ("Straight away, no request"), and analyses the posting again too ("Analyse again too").
- Not asked, as following from the answers: "View PDF" stays the main action; the archiving happens when the run starts, so a waiting run changes nothing; the archived versions aren't shown until F27.
