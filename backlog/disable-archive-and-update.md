---
title: Disable archiving and the one-time update of old applications
id: F56
version: next version
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28: "There is no need to delete files or code, lets just disable some of the features that are bugged right now." The features named as bugged are archiving (archive, restore and delete) and the one-time update card of [application-uuids](application-uuids.md).

## Behaviour

- **Archiving is off for this version.** No archive, restore or delete button anywhere in the UI. The sidebar's list of resumes ([sidebar-resume-list](sidebar-resume-list.md)) doesn't look at `archived_at`: there is no Archived list and no archived state. No application is archived today (the user: "There are no archived applications right now, lets just forget this feature for this version").
- **The one-time update card is off.** The home page no longer shows "Update the saved applications". Old dated folders keep being read as they are today (an application ID is a UUID or an old dated folder name, [application-uuids](application-uuids.md)).
- **The code stays.** Nothing of either feature is deleted: the routes (`/api/applications/[id]/archive`, `/api/runs/[runId]/archive`, `DELETE /api/applications/[id]`), the server action `updateApplications`, the core and app code and their tests stay as they are, unused by the UI. The exception is the table's archive and delete buttons and its delete dialog, which go with the table's code ([sidebar-resume-list](sidebar-resume-list.md)).

## Acceptance criteria

- [ ] No page shows an archive, restore or delete button, an Archived list, or an "archived" state.
- [ ] The home page doesn't show the update card, even with an old dated folder in the profile.
- [ ] The routes, the server action, and their code and tests are still there, and their tests pass.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This file says `version: implemented` in the implemented format; `backlog/index.md` lists it under Implemented; [runs-list-changes](runs-list-changes.md), [home-applications-table](home-applications-table.md) and [application-uuids](application-uuids.md) say that their archive and update parts are disabled in the UI since this task.

## Technical notes

- `src/app/page.tsx`: drop `readUpdate`, `updateNeeded`, `ApplicationUpdate` from the page; keep `src/components/application-update.tsx`, `src/app/update.ts`, `src/core/application/update.ts` and `updateApplications` in `src/app/actions.ts`.
- The list's derivation (`src/core/home/table.ts`, reworked by [sidebar-resume-list](sidebar-resume-list.md)) offers no Archive, Restore or Delete action and ignores `archived_at`; `summarizeApplication` may keep reading it.
- Built together with [sidebar-resume-list](sidebar-resume-list.md), in its own commit.

## Depends on

- [runs-list-changes](runs-list-changes.md), [home-applications-table](home-applications-table.md), [application-uuids](application-uuids.md) (implemented).

## Rules it follows

- Art. IV.8 (nothing is deleted), IX.5 (no new code for a disabled feature).

## Notes

- Decided 2026-11-28 (the user), asked which features are bugged and should be disabled with their code kept: "Archive, restore, delete" and "One-time update card". Not chosen: the home table and tabs (replaced instead, by [sidebar-resume-list](sidebar-resume-list.md)), and pasting the text / Indeed rows (kept).
