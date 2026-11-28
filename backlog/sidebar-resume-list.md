---
title: The sidebar lists the resumes as cards, and the main screen shows the selected one
id: F55
version: next version
reported: 2026-11-28
---

## Problem

The home page's table, with its Ready, Generating and Archived tabs ([home-applications-table](home-applications-table.md)), is heavier than the user needs. The user, on 2026-11-28, asked to simplify the app: the sidebar starts with the selected profile and lists the resumes as cards under an "Add" button, and clicking a card shows that resume's progress at the top of the main screen with its output below.

## Behaviour

### The sidebar

- **Width.** On wide screens (Tailwind's `md` and up, where the sidebar shows today) the sidebar takes 20% of the screen's width. The resume list scrolls on its own when it is longer than the screen; the name, the profile, the button and the dark-mode toggle stay in view.
- **From top to bottom:**
  1. the app's name, "Resume Manager", linking to the home page, as today;
  2. the selected profile, with the profile picker as today ([profile-picker](profile-picker.md));
  3. an **"Add link"** button;
  4. the **list of resumes**, one card each;
  5. the dark-mode toggle, at the bottom, as today ([dark-mode](dark-mode.md)).
- **The "Resumes" link is removed.** The app has no other page for now: the home page and each resume's page, both reached from the sidebar.
- **Narrow screens** are unchanged: the top bar with the name and the menu button that opens this same sidebar ([visual-pass](visual-pass.md)).

### "Add link"

- It opens the dialog that adds links today (one link per line, each becomes its own application, [list-of-posting-urls](list-of-posting-urls.md)), with the same checks and the same skipping of links the profile already has ([link-handling-changes](link-handling-changes.md), decision 14).
- **When at least one link was added, the dialog closes.** The lines that were skipped are then reported once under the "Add link" button, with the messages used today (e.g. "Line N (link): Skipped: it is already saved in application <id>."). The report goes away when the dialog is opened again.
- **When nothing was added** (a line was refused, or every link was skipped), the dialog stays open and says why, as it does today.
- The main screen stays where it is; the new cards appear in the list.

### The list of resumes

- **What it lists:** every application of the selected profile, and every run of the selected profile that has no application yet (a link waiting to fetch). Another profile's applications and runs never appear (Art. III.7). Archived applications are not treated apart ([disable-archive-and-update](disable-archive-and-update.md)).
- **Order:** newest first. The cards without `fetched_at` (links waiting or being fetched, failed fetches, Indeed links still without their text) come first, newest added first as far as the runs in memory know it; then the others by `job.md`'s `fetched_at`, newest first.
- **Each card shows:**
  - the status as the glowing ball of [home-applications-table](home-applications-table.md): running and finished green, failed red, needing the posting's text amber, the others grey; the running one pulses;
  - the job's title, or its link while the title isn't known ([job-posting-details](job-posting-details.md));
  - the company under it, in a smaller font, as plain text (the card itself is the link);
  - the state: "waiting to fetch", "fetching the posting", "waiting", "running", "needs the posting's text", "failed", "cancelled", and for a finished application "draft" or "ready" (its `resume.md` status), or "has problems" when one of its files isn't valid (Art. IV.6).
- **Cards have no buttons**, with one exception: the card of a link waiting to fetch has an X, "Remove link", which removes it from the fetch queue with nothing saved ([runs-list-changes](runs-list-changes.md)).
- **Clicking a card** opens that resume on the main screen. The card of the resume shown is highlighted with the green accent, as the selected sidebar entry was (decision 7).
- **The list refreshes** from `GET /api/runs` every 2 seconds, on every page, and at once after an action of the same tab, as the home table did. Each refresh tells about the runs that ended ([notify-when-run-ends](notify-when-run-ends.md)), so notifications work on every page.

### The main screen of a resume

- **At the top, its progress and its actions:**
  - with a run of the resume in memory (waiting, running, or ended and still listed): its steps, timer, token counts, context-size warnings, error, and the X that cancels it while it can be cancelled, as the application page and the "In progress" card show them today ([run-progress](run-progress.md), [context-size-warning](context-size-warning.md), decision 5);
  - without one (for example after the app restarts): its state, as on the card;
  - in both cases, the actions the resume allows, side by side, each its own button, the main one first and highlighted: "Remove link", "Cancel", "Try again", "Paste the text", "View PDF". Which actions a resume allows, and which one is its main action, are as decided for the home table's rows ([home-applications-table](home-applications-table.md)), without Open, Archive, Restore and Delete. "View PDF" opens `/applications/<id>/pdf` in a new tab and is disabled, with its tooltip, while the resume can't be printed (Art. VI.7). "Paste the text" opens the paste dialog as today.
- **Below it, the output:** everything the application page shows today, in the same layout: the resume editor and preview, the implied skills, the verification, the sources, the analysis and the posting.
- **A link waiting to fetch** has no application yet. Its page shows its progress ("waiting to fetch", then "fetching the posting") and its "Remove link" button; once its fetch starts and its application exists, that page shows the application's page.
- The page refreshes when its run ends, however it ends (decision 6).

### The home page

- With no resume selected, the main screen shows:
  - the profile's state ("Profile of <name> is valid."), or its problems (Art. IV.6), as today;
  - the template's state, or its problems, as today;
  - the ignored folders and the profile picker while no profile is chosen, as today;
  - **a box for a posting whose link can't be fetched:** the posting's text and its link, both required, and "Generate resume" (as the form's old "Paste text" tab had them, [paste-posting](paste-posting.md)).
- **What the box does with the link** follows decision 14, one application per link:
  - a link whose application failed or was cancelled (for example an Indeed link that couldn't be fetched): the text goes into that application's `job.md` (every other field kept, written atomically, Art. IV.7–8), and its generation starts again;
  - a link whose application is waiting, running or finished: nothing is added, and the box says so;
  - any other link: a new application, as pasted text makes one today.
- After sending, the box empties and the main screen stays on the home page; the new card appears in the list.

### What goes away

- The home page's table, its tabs, the "In progress" card, the "Add links" button at the top right and the "Resumes" heading: their code is deleted (the user, 2026-11-28: "You can delete the code of the table and the tabs").

## Acceptance criteria

- [ ] On wide screens the sidebar is 20% of the screen's width and shows, from top to bottom: "Resume Manager", the profile picker, "Add link", the cards, the dark-mode toggle. The "Resumes" link is gone. Narrow screens work as before.
- [ ] "Add link" adds links as the old modal did; the dialog closes when at least one link was added and the skipped lines show once under the button; it stays open with the reason when nothing was added.
- [ ] The list shows every application and every not-yet-fetched link of the selected profile only, newest first as described, each card with its ball, title (or link), company and state; only a link waiting to fetch has an X.
- [ ] Clicking a card opens its page; the shown card is highlighted.
- [ ] A resume's page shows its run's progress at the top while a run is in memory, its state otherwise, and its actions side by side; below, everything the application page shows today.
- [ ] A link waiting to fetch opens a page with its progress and "Remove link", which shows the application once it exists.
- [ ] The home page shows the profile's state and problems, the template's state, and the paste box; the box follows decision 14 as described, and makes a new application otherwise.
- [ ] Notifications of ended runs still appear on every page.
- [ ] The table, tabs and "In progress" card code is deleted, with any shadcn/ui file only they used.
- [ ] Tests cover, with the model and the fetcher mocked (Art. IX.2): the list's derivation (which cards, their order, state, colour, actions and main action), the paste box's three cases, another profile never listed.
- [ ] The app is checked in a browser against `npm run dev` with `PROFILES_DIR=./example-profiles OLLAMA_THINK=false` (Art. III.5), at a wide and a narrow width, light and dark, with no request leaving the machine (Ollama replaced by a local listener, as F26 was checked). Screenshots go in a folder outside the repository that the user knows about, and are deleted at the end.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This file says `version: implemented` in the implemented format; `backlog/index.md` lists it under Implemented; [home-applications-table](home-applications-table.md), [visual-pass](visual-pass.md), [paste-posting](paste-posting.md) and the README describe the new layout.

## Technical notes

- Layout and sidebar: `src/app/layout.tsx` (the aside's `w-60` becomes the 20% width), `src/components/app-sidebar.tsx` (order, the "Add link" button, the list; `NavLink`/`NavItem` in `src/components/nav-link.tsx` go if nothing else uses them), `src/components/mobile-menu.tsx`.
- The list's derivation is pure core code (Art. V.3): rework `src/core/home/table.ts` (`homeTable`, `HomeRow`, `RowAction`, `RowTone`, states, main actions) into the list, dropping tabs, counts, `firstTab`, and the Open, Archive, Restore and Delete actions. Its inputs stay `summarizeApplication` (`src/core/application/summary.ts`) and the runs in memory.
- `GET /api/runs` (`src/app/api/runs/route.ts`, `src/app/home.ts`) answers `{ runs, list }` instead of `{ runs, table }`; the runs are unchanged, so notifications are unchanged (`src/components/run-notifications.ts`).
- Components: the list (a client component, polling as `src/components/home-table.tsx` did), the add-link dialog (`src/components/add-links-dialog.tsx`), the paste dialog (moved out of `home-table.tsx` into its own file, for the resume's page), the top area of a resume's page (replacing `src/components/retry-run.tsx`, and using `RunProgress`/`RunSteps`/`useRun` from `src/components/use-run.tsx` and `useActiveRun` from `src/components/use-active-run.ts`). Delete `src/components/home-table.tsx`, and `src/components/ui/table.tsx`, `src/components/ui/tabs.tsx` and `src/components/ui/dropdown-menu.tsx` if nothing else uses them.
- Pages: `src/app/page.tsx` (the home page and its box), `src/app/applications/[id]/page.tsx` (the top area), and a page for a link waiting to fetch, resolved among the selected profile's runs only (Art. III.7), for example `src/app/runs/[runId]/page.tsx`. Run IDs, like application IDs, may appear in URLs; the profile never does (decision 1).
- The paste box posts `{ posting, url }` to `POST /api/applications` (`src/app/api/applications/route.ts`, `enqueueRun` in `src/app/run.ts`), which gains the check of decision 14 for pasted text. The saved links are read as for a list of links (`readSavedLinks`, `skipKnownLinks` in `src/core/posting/known-links.ts`); text for a failed or cancelled application goes in as `pasteApplication` does (`src/app/run.ts`, `POST /api/applications/[id]/posting`).
- Icons only through `src/components/icon.tsx` (decision 10).
- No new dependency (Art. IX.4).

## Depends on

- [home-applications-table](home-applications-table.md), [runs-list-changes](runs-list-changes.md), [application-uuids](application-uuids.md), [link-handling-changes](link-handling-changes.md) (all implemented).
- Built together with [disable-archive-and-update](disable-archive-and-update.md).

## Rules it follows

- Art. III.7 (only the selected profile's applications and runs are listed, opened and pasted on), III.4 (no posting text in the list, the logs or the stream), IV.6 (an invalid file makes its card "has problems"), IV.7–8 (pasted text keeps every field of `job.md`, written atomically), V.3 (the list's derivation is core code), V.8 (progress per step), V.9 and VI.7 ("View PDF" refuses a resume that can't be printed yet), II.7 (the pasted posting is untrusted input, as before).

## Notes

- Decided 2026-11-28 (the user): "1. On the side-bar, the first thing should be the selected profile. 2. Below the profile, we must start a list of resumes, with a button 'Add' between the list and the profile. Use 20% of the horizontal size to this list. 3. Each resume should be a card. When clicking on it, the progress of it should be shown on the main screen on the top, and the generated output right below it."
- Decided 2026-11-28 (the user, the sidebar): "Keep the name at the top, and remove the link. The app wont have any other page for now. The dark-mode toggle can be kept at the bottom. 'Add' just opens a dialog for the link of the applications, that must be closed after confirming the adition." The name stays above the profile.
- Decided 2026-11-28 (the user, the home page): "You can delete the code of the table and the tabs. On the home page, show the profile's state, its problems, the template's state and an input box for resumes that can't fetch a link. Change the 'Add' button on the sidebar to 'Add link'". The box is one text box with its link (chosen over a box per failed fetch and a box with a list of applications). This changes decision 11, where pasting was offered only on a row whose fetch failed.
- Decided 2026-11-28 (the user): the list shows every application, archived ones included ("Everything, archived too"); then, archiving being disabled: "There are no archived applications right now, lets just forget this feature for this version".
- Decided 2026-11-28 (the user): the main screen's output is everything the application page shows today ("Whole application page").
- Decided 2026-11-28 (the user): without a run in memory, the top shows the state and the actions ("Its state and actions").
- Decided 2026-11-28 (the user, the actions): "Main screen only. A link still waiting to fetch has no application to open, so its card has an X 'Remove link', but it is clickable".
- Decided 2026-11-28 (the user): pasted text whose link already has an application follows decision 14 ("Follow decision 14").
- Decided 2026-11-28 (the user): after adding, the screen stays where it is ("Stay where you are"); the dialog closes when at least one link was added and reports the skipped lines once under the button ("Close, report skips"); the top area's actions are side by side ("Side by side").
- Not discussed with the user: narrow screens stay as they are today; the order of the cards without `fetched_at` (first, newest added first) and the company as plain text on the card (a link inside a clickable card isn't valid HTML) are the smallest behaviour within what was decided.
