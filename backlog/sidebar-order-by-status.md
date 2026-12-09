---
title: Order the sidebar's resumes by status
id: F73
version: next version
priority: P3
reported: 2026-12-09
---

## Problem

Tested on 2026-12-09: the list of resumes in the sidebar (F55, decision 22) is ordered by date, newest first, whatever each resume's state. A running or waiting resume can sit below finished ones, and drafts mix with cancelled runs. The user wants the list ordered by status.

## Behaviour

- The cards are grouped by their state, in this order:
  1. running, with "fetching the posting";
  2. waiting, with "waiting to fetch";
  3. needs the posting's text;
  4. failed;
  5. has problems;
  6. draft;
  7. ready;
  8. cancelled.
- Within one state the order is as today: newest `fetched_at` first, then by key; cards without a date keep today's rule (the fetch queue's newest link first, then the other runs in the registry's order, then the cards with no run).
- Only the order changes: each card's state, colour, label, actions and content stay as they are.

## Acceptance criteria

- [ ] `resumeList` (`src/domain/job-application/resume-list.ts`) orders cards by the state order above, then by today's order within a state; its doc comment says so.
- [ ] Unit tests in `src/domain/job-application/resume-list.test.ts`: one card of each state comes out in the order above; two drafts come out newest first; a waiting run without a date and a waiting run with one keep today's relative order.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- The order is pure and lives in the domain (Art. V.3): `compare` in `resume-list.ts` first compares the cards' states (`CardState`) by their rank, then falls back to today's comparison.
- The home page and the sidebar read the same list (`readHome`), so both follow it.
- Don't run the app; the user checks it (Art. IX.7).

## Depends on

Nothing.

## Decisions

- Decided 2026-12-09 (the user): running > waiting > draft > cancelled, and the other states placed as above ("needing action above drafts"); within a state, newest first as today.
