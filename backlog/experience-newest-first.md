---
title: Order the experience from the most recent job to the oldest
id: F75
version: next version
priority: P1
reported: 2026-12-09
---

## Problem

Tested on 2026-12-09: the resume's experience section wasn't ordered from the most recent job to the oldest. The Ireland template's rules already say "Professional Experience: most recent job first", and the tailoring prompt loads them (Art. VII.2), but the model doesn't always follow them. The order must not depend on the model (Art. V.6).

## Behaviour

- Whenever the model writes or fixes `resume.md` (a new resume, "Try again", "Regenerate", and the fix of F68 (The model fixes verification problems, then verifies again)), the code orders `experience` from the most recent job to the oldest before the file is saved:
  - current jobs (`end: present`) first;
  - then by `end`, latest first;
  - jobs with the same `end` (two current jobs included) by `start`, latest first;
  - jobs equal on both keep the model's order.
- Only the order changes: no job is added, removed or edited (Art. II.1), and each keeps its `sources`.
- A hand edit in the resume editor (F21) keeps the user's order: saving doesn't reorder.
- Other sections (education, projects, …) keep the model's order.

## Acceptance criteria

- [ ] A pure function in the domain orders experience items as above, with unit tests: a current job before ended ones; ended jobs by `end`, latest first; two current jobs by `start`; equal dates keep their order; `YYYY-MM` and `YYYY-MM-DD` dates compare correctly.
- [ ] With the model mocked, a tailoring reply whose experience is oldest first is saved newest first (`src/use-cases/pipeline/tailor-resume.test.ts`), and a fix that changes a job's dates saves experience in the new order.
- [ ] Saving a hand edit with experience in another order keeps that order (`saveResume`).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the model is mocked in tests (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- The ordering is pure and goes in `src/domain/resume/` (Art. V.3), e.g. `experienceNewestFirst`. Frontmatter dates are `YYYY-MM` or `YYYY-MM-DD` (Art. IV.4), so they compare as text once `present` is handled; a `YYYY-MM` date counts as the start of its month.
- Apply it in the tailor step (`src/use-cases/pipeline/tailor-resume.ts`, before it returns the resume) and after the fix (`applyFixes` in `src/domain/resume/fix.ts`, or `fix` in `src/use-cases/pipeline/verify.ts`). The fix's `fixes` entries keep the `where` they had before the reorder; the second verification then checks the reordered resume with its new paths. A dismissal whose item moved may not carry over (dismissals are matched by `check`, `where` and `claim`, `src/domain/verification/update.ts`): acceptable, since the fix only reorders when it changed a job's dates.
- Art. II.2 allows reordering. Art. VII.2: the template's "most recent job first" rule stays in the template, and the code makes sure of it.
- Don't read `profiles/` (Art. III.5). Don't run the app; the user checks it (Art. IX.7).

## Depends on

Nothing.

## Decisions

- Decided 2026-12-09 (the user): experience goes from the most recent job to the oldest; the code sorts it after the model writes or fixes the resume (current jobs first, then by end date, newest first, ties by start date), and a hand edit keeps the user's order.
- Decided 2026-12-09 (the user): priority P1.
