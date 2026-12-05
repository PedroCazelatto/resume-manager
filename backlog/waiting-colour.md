---
title: A colour of its own for waiting resumes
id: F62
version: next version
reported: 2026-12-05
---

## Problem

The user, on 2026-12-05: "Lets define another colour for the waiting status, leaving gray for cancelled." Today a waiting resume and a cancelled one both show a grey light.

## Behaviour

- A resume that is waiting, in the run queue (`waiting`) or the fetch queue (`waiting to fetch`), shows a sky (light blue) light, wherever the light shows (the sidebar card, the top area).
- `cancelled` stays grey.
- `fetching the posting`, which is work in progress like `running`, shows green. It can't happen while fetching is off (decision 18).
- The other colours stay (decision 37): green for `ready` and `running`, blue for `draft` and `needs the posting's text`, red for `failed` and `has problems`.

## Acceptance criteria

- [ ] `waiting` and `waiting to fetch` are sky, `fetching the posting` green, `cancelled` grey.
- [ ] Tests cover each of those states' colour, with fictional data only (Art. III.5).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass. The user checks the running app (Art. IX.7).
- [ ] This task is marked done as the backlog's rules say (Art. X.2).

## Technical notes

- A `sky` tone in `CardTone` and `deriveCard` (`src/domain/job-application/resume-list.ts`), and its light in `src/components/status-ball.tsx`.

## Depends on

- F55 sidebar resume list, F60 resume page changes (the colours). Both implemented.

## Rules it follows

- Art. III.5, IX.7.

## Notes

- Decided 2026-12-05 (the user): sky, light blue, for waiting ("Sky (light blue)"). Not asked, as it can't happen now: `fetching the posting` is green, as work in progress.
