# Backlog

One file per task. Each file's header says which version carries it: `implemented`, `next version`, or `future version`, and may give a `priority` (P1 first, then P2, then P3). This index repeats that status and priority so no file has to be opened to see them; update both together.

Every task file must be doable by a fresh agent that has read only the constitution and that file (constitution Art. X.5): the problem, the behaviour, acceptance criteria, technical notes, what it depends on, and the decisions already made. A file with an open question is not ready; ask the user and write the answer in.

How the next task is chosen: use the app for real applications, write down what slowed you down or what you didn't trust as a new task file, and pick from there. Speed never outranks truthfulness or privacy.

## Next version

Build order, decided 2026-11-21: the quickest tasks first, as far as what each depends on allows, and one task at a time, because almost every task touches the same files (`src/use-cases/runs/registry.ts`, `src/domain/run/queue.ts`, `src/components/runs-list.tsx`). The order is runs-list-changes, job-posting-details, application-uuids, and home-applications-table last. A task still waiting for the user's answer to a question moves down, and the next one goes first.

Also decided 2026-11-21 (the user): the next version keeps only link-handling-changes (since implemented), runs-list-changes (since implemented), job-posting-details (since implemented), application-uuids (since implemented) and home-applications-table (since implemented). Browser-extension, edit-before-restart and runs-list-push move to the future version.

Every task decided on 2026-11-21 is implemented.

Decided 2026-11-28 (the user): the next version simplifies the app and its code. It carries five tasks, built one at a time in this order: "Fix, UI, then restructure", then the profile view in the new structure. All five are since implemented: implied-skill-other-name (F54), sidebar-resume-list (F55), disable-archive-and-update (F56), layered-structure (F57) and view-profile (F58).

Added 2026-11-28 (the user): the backlog's migration (Art. X.2, docs only), F61, F60 and F59 are done, in that order. Every task of this version is done.

Added 2026-12-05 (the user), built after constitution 16.0.0 is committed: F63 and F64 are done. Every task of this version is done.

Added 2026-12-07 (the user), from testing the app: problems to fix, each with a priority in its header. P1 is a wrong resume or a blocked PDF, P2 resume quality and the verification work the model should do, P3 the page's layout. They are built one at a time in this order, because F66, F67, F68 and F71 share the resume page and the Verification card. F66, F67 and F68 rely on constitution 17.0.0, committed 2026-12-07. F69 (Say each availability once, without reasons) was merged into F65 the same day. Every task of this version is done.

Added 2026-12-09 (the user), from testing the app, with the priorities in their headers (the user made F75 P1). They are built in priority order: F76, F75, F74, then F72 and F73. They touch different files, so they don't have to wait for each other. Every task of this version is done.

Added 2026-12-17 (the user): F77, F45 and F53 move to the next version, planned with the user the same day. They are built one at a time, in this order: F53, F45, then F77, which builds on F45's extension. All three are implemented.

Added 2026-12-18 (the user): F79, planned with the user the same day. It is built once constitution 18.0.0 is committed.

- [redo-steps.md](redo-steps.md) — Redo a step of a resume, alone or with the steps after it (F79)


## Future version

Added 2026-12-09 (the user): F05 and F08 need planning in a session of their own before they can be built, planned together but built as separate tasks. (F77 too, moved to the next version on 2026-12-17.)

Added 2026-12-16 (the user): F77 fills inputs only; clicking the form's buttons is F78, planned once input filling works.

- [click-form-buttons.md](click-form-buttons.md) — Click an application form's buttons through the browser extension (F78, to be planned after F77 works)

- [edit-before-restart.md](edit-before-restart.md) — Edit the posting or add a note before starting a run again (F52)

- [create-and-rename-profiles.md](create-and-rename-profiles.md) — Create and rename profiles in the app (F04)
- [profile-editor.md](profile-editor.md) — Edit profile files in the app (F05, to be planned with F08)
- [cv-import.md](cv-import.md) — Import an existing CV (F06)
- [guided-interview.md](guided-interview.md) — Guided interview that fills the profile (F08, to be planned with F05)
- [one-click-pdf.md](one-click-pdf.md) — One-click PDF (F23)
- [regenerate-application.md](regenerate-application.md) — Regenerate the resume with a change request (F27)
- [debug-logging.md](debug-logging.md) — Opt-in debug logging (F31)
- [database-storage.md](database-storage.md) — Move all data into a local database (F43)
- [indeed-postings.md](indeed-postings.md) — Send a posting from your browser with a bookmarklet (fallback for Indeed) (F44)
- [posting-sufficiency-check.md](posting-sufficiency-check.md) — Check whether the posting says enough before writing the resume (F49)

## Implemented

Finished tasks, by ID and title. Their files are deleted once they are done (constitution Art. X.2); their decisions that still hold are in [`decisions.md`](../decisions.md), and git history keeps the files.

- F01 — Profile schemas and validation
- F02 — Fictional example profile
- F03 — Profile picker
- F07 — Write approved implied skills back to the profile
- F09 — Paste the job posting
- F10 — Give a link to the job posting instead of pasting it
- F11 — Ireland resume template
- F12 — Posting analysis and fit/gap
- F13 — Tailored resume
- F14 — Choose the resume's language
- F15 — Check names, dates and numbers
- F16 — Approve or reject implied skills
- F17 — Model review of every claim
- F18 — Show where each resume line comes from
- F19 — Try a failed run again
- F20 — Resume preview with page count
- F21 — Edit the resume with a live preview
- F22 — Save as PDF through the print dialog
- F24 — Draft and ready status
- F25 — Save every run in its own folder
- F29 — Local model through Ollama
- F30 — Step-by-step progress
- F32 — Cancel a running generation
- F33 — Accept a list of job links at once
- F34 — Dark mode
- F35 — Make the interface look good
- F36 — Show the run timer as MMmSSs
- F37 — The model timed out before writing the resume
- F38 — Notify when a run ends
- F39 — Reconnect to a running generation
- F40 — Warn when a model call won't fit the context window
- F41 — Catch numbers written as words
- F42 — Queue runs and track them on the server
- F51 — Write every resume in English and remove the language choice
- F47 — Link handling changes decided on 2026-11-17
- F48 — Remove, cancel and archive runs, and other Runs list changes decided on 2026-11-17
- F50 — Name application folders with a UUID, and update old applications
- F46 — Job posting details: title, company, source and more
- F26 — Home page as one table of all applications, with the queue in tabs
- F55 — The sidebar lists the resumes as cards, and the main screen shows the selected one
- F56 — Disable archiving and the one-time update of old applications
- F57 — Reorganize the code into domain, use cases, ports and adapters
- F58 — View the selected profile in the app
- F59 — Time each step of a run, and the run's total
- F60 — Resume page changes
- F61 — Turn fetching off, and start a resume from a posting's text
- F62 — A colour of its own for waiting resumes
- F63 — Decide implied skills on the home page, once per skill
- F64 — Regenerate a done resume from the current profile
- F54 — Keep a run going when an implied skill is named differently in the skills list
- F65 — Write the resume in the first person, and say each availability once
- F66 — Print the PDF whatever verification found
- F67 — Review findings must quote what they flag
- F68 — The model fixes verification problems, then verifies again
- F71 — The resume page in one column, with the PDF in place
- F70 — Clickable header links with LinkedIn and GitHub icons
- F76 — Verification accepts the same meaning in other words, and the fix keeps true lines
- F72 — Fit/gap with must-haves and nice-to-haves in their own groups, without the keywords line
- F73 — Order the sidebar's resumes by status
- F75 — Order the experience from the most recent job to the oldest
- F74 — Header links without icons
- F53 — Push the resume list and the run's progress over a WebSocket instead of polling
- F45 — Start a resume from the job page you're on, through a browser extension
- F77 — Fill job application forms through the browser extension

## Out of scope

Not planned, and without a task file:

- Cover letters
- Application status tracking
- DOCX output
