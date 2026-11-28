---
title: Time each step of a run, and the run's total
id: F59
version: next version
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28: "add timers to each step of the processing, and when one step if finished, keep showing the time it took on that step. Also add a total timer for each application."

Today one timer counts from when the run started on the server, and it shows only next to the running step (F30 run progress, F36 timer format, F39 reconnect to a run). A finished step shows only ✓, and nothing shows how long the whole run took.

## Behaviour

- **Each step has its own timer** in the resume page's top area (F55 sidebar resume list), next to the step's label. The running step's timer counts from when that step started, in the `MMmSSs` format (F36), followed by the model's progress as today: `(00m20s · writing, 310 tokens)`.
- **A finished step keeps the time it took**: `✓ Writing the tailored resume (01m12s)`. A step that failed, or during which the run was cancelled, keeps the time it ran until it stopped.
- **Every step the top area lists is timed**: fetch, analyse, save, tailor, check and review.
- **The total** is the time the run spent working: the sum of its steps' times. Waiting doesn't count, whether in the fetch queue, in the run queue, or for the posting's text to be pasted (an Indeed link, a failed fetch). It ticks while the run works and stops when the run ends, done, failed or cancelled; a failed or cancelled step counts until it stopped.
- **Where the total shows:**
  - in the top area, as a line under the steps: `Total 02m20s`;
  - on the resume's sidebar card, as the time alone on a line under the card's state: `02m20s`. It ticks while the run works, then shows the final total once the run ends.
- **Times belong to one run, not to the application's history.** "Try again" and "Verify again" start a new run whose total starts from zero; the steps it skips, because their output is already saved, show no time.
- **Times are kept in memory**, with the run, while the server runs. After a restart, or for a run that ended before this task was built, the steps and the card show no time and the top area no total. Nothing is written to the application's files.

## Acceptance criteria

- [ ] The running step's timer counts from the start of that step, not of the run, with the model's progress after it as today.
- [ ] Each finished step keeps its time; a failed or cancelled step keeps the time it ran until it stopped.
- [ ] The top area shows `Total MMmSSs` under the steps: ticking while the run works, final once it ends.
- [ ] The sidebar card shows the total alone under its state: ticking while the run works, final once it ends.
- [ ] The total counts only the steps' times: no wait in the fetch queue, the run queue, or for pasted text.
- [ ] "Try again" and "Verify again" start a new total from zero; the steps they skip show no time.
- [ ] Times come from the server and survive a page reload or a second tab, as the run timer does today (F39); after a server restart there are none.
- [ ] Tests cover, with the clock faked and the model mocked: each step's time; a failed and a cancelled step; the total, with waits in both queues and for pasted text left out; a "Try again" that skips saved steps; the card's total while running and once ended.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass. The user checks the running app (Art. IX.7).
- [ ] This task is marked done as the backlog's rules then say, and `backlog/index.md` is updated.

## Technical notes

- The times come from the run registry's clock (`now`, passed into `createRunRegistry` in `src/composition/runs.ts`), never from the domain, which reads no clock (Art. V.3). The registry already stamps the run's start (`startRun`, the `started` event's `at`); a step's start and end are stamped the same way when the registry records its `step` events, for the fetch queue's `fetch` step and for the pipeline's steps.
- The steps' times and the total are worked out in `src/domain/run/` (pure, tested), next to `runSteps` in `queue.ts`, from those stamps.
- They reach the UI as the steps do today: on `RunSummary` (`src/use-cases/runs/registry.ts`) for `GET /api/runs`, on the `ResumeCard` (`src/domain/job-application/resume-list.ts`) for the sidebar, and in the run's event stream (`/api/runs/[runId]/events`) for the top area.
- The browser ticks the running step's timer and the total from the server's times, as it does today with `elapsedSeconds` (`src/domain/run/reconnect.ts`), so a reload or a second tab shows the same times.
- UI: `src/components/use-run.tsx` (`RunProgress`, `RunSteps`, `STEP_LABELS`), `src/components/resume-top.tsx`, `src/components/resume-list.tsx`. The format is `formatElapsed` in `src/lib/utils.ts` (F36).
- No new dependency (Art. IX.4). Nothing about the posting or the profile reaches the logs (Art. III.4).

## Depends on

- F30 run progress, F36 timer format (`MMmSSs`), F39 reconnect to a run (the times come from the server), F42 run queue, F55 sidebar resume list (the top area and the cards). All implemented.

## Rules it follows

- Art. III.4, V.3 (the domain reads no clock), V.8 (progress is shown), IX.2, IX.4, IX.7.

## Notes

- Decided 2026-11-28 (the user), before the build: next version ("Next version"); the step times and the total in the top area, and the total on the sidebar card too ("Top area, total on the card"); kept in memory ("In memory"); the total is this run's, without waiting ("This run, no waiting"); the card's total ticks, then stays ("Live, then kept"); a failed or cancelled step keeps the time it ran ("Time until it stopped"); waiting for pasted text doesn't count ("Doesn't count"); `Total 02m20s` in the top area and the time alone on the card ("Time alone on the card").
