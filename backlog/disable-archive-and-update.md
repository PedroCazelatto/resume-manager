---
title: Disable archiving and the one-time update of old applications
id: F56
version: implemented
reported: 2026-11-28
---

## What it does

- **Archiving is off in the UI for this version.** No page has an archive, restore or delete button, an Archived list, or an "archived" state. The sidebar's list of resumes ([sidebar-resume-list](sidebar-resume-list.md)) doesn't look at `archived_at`: an archived application, if there were one, is listed like any other (none is archived today).
- **The one-time update card is off.** The home page no longer shows "Update the saved applications", even with an old dated folder in the profile. Old dated folders are still read as before ([application-uuids](application-uuids.md)).
- **The code stays.** The routes (`/api/applications/[id]/archive`, `/api/runs/[runId]/archive`, `DELETE /api/applications/[id]`), the server action `updateApplications`, `src/use-cases/job-application/archive.ts`, `src/use-cases/job-application/update.ts`, `src/domain/job-application/archive.ts`, `src/domain/job-application/update.ts`, `src/components/application-update.tsx` and their tests are unchanged and pass. Only the table's archive and delete buttons and its delete dialog went, with the table ([sidebar-resume-list](sidebar-resume-list.md)).

## Where it lives

- `src/app/page.tsx`: no longer reads or shows the update (commit `5ba7206`).
- `src/domain/job-application/resume-list.ts`: offers no Archive, Restore or Delete action and ignores `archived_at`; `GET /api/runs` no longer lists archived runs.

## Tests

- `src/domain/job-application/resume-list.test.ts` ("never offers Open, Archive, Restore or Delete, and ignores archived_at") and `src/app/home.test.ts` ("lists an archived application like any other while archiving is disabled").
- The tests of the kept code (`src/app/archive.test.ts`, `src/app/update.test.ts`, `src/domain/job-application/archive.test.ts`, `src/domain/job-application/update.test.ts`) pass unchanged.
- Checked in the browser with [sidebar-resume-list](sidebar-resume-list.md) on 2026-11-28: no archive, restore or delete anywhere, and no update card.

## Rules it follows

- Art. IV.8 (nothing is deleted), IX.5 (no new code for a disabled feature).

## Notes

- Decided 2026-11-28 (the user), asked which features are bugged and should be disabled with their code kept: "Archive, restore, delete" and "One-time update card". Not chosen: the home table and tabs (replaced instead, by [sidebar-resume-list](sidebar-resume-list.md)), and pasting the text / Indeed rows (kept). The user, the same day: "There are no archived applications right now, lets just forget this feature for this version".
