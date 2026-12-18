# Open questions

Questions waiting for your decision, numbered. Answer them in `ANSWERS.md` by number, whenever you have time. I read both files before starting related work and record each answer in the docs (the task's file in `backlog/`, or `decisions.md`). Answered questions stay here. Both files are committed: I commit the questions, you commit the answers.

Your answers will be recorded in the backlog and in `decisions.md`.

## Waiting for an answer

### 1. Indeed rows and "Try again" (F45 browser-extension, F47 link-handling-changes, F48 runs-list-changes)
Asked 2026-11-21, from the conflict check of the next version's tasks.

F48 gives every row whose fetch failed a "Try again" button, and today "Try again" on such a row makes the server fetch the link again. F47 says an Indeed row is "like a failed fetch but without any request to Indeed", and F45's error message says "open the link once yourself, then try again". So the docs don't say whether an Indeed row has "Try again", or what it does with and without the extension. They also don't say what becomes of a link the extension fails to read (security check, 30-second timeout).

Options:
1. **(Recommended)** Without the extension, an Indeed row offers only "Paste the text" and the archive button, with no "Try again". With the extension installed, it also offers "Try again", which asks the extension to read the page again. A link the extension fails to read becomes that same row, showing the reason.
2. Indeed rows never have "Try again", with or without the extension. To read the page through the extension again, the user adds the link again (F50 then starts the same application again).
3. "Try again" is always shown on Indeed rows. Without the extension, it says how to install it.

### 2. Writing a resume again after an edit (F52 edit-before-restart, constitution Art. VI)
Asked 2026-11-21, from the conflict check of the next version's tasks.

Art. VI says "Regenerating it needs a change request from the user". In F52, an edited posting text or a new analysis note makes the run start again from the analysis, and "every later step runs again". A run that failed or was cancelled during the checks or the review already has a `resume.md`. So that resume would be written again even when the user gave no resume note, which means no change request.

Options:
1. **(Recommended)** Saving the Edit dialog counts as the user's request. The old `resume.md` and `verification.md` move into `archive/<NN>/` first, and `change_request` is written only when there is a resume note. I edit Art. VI to say so, and you review it before it is committed.
2. When a resume already exists, the dialog requires a resume note before an edited text or an analysis note can be saved.
3. An edited text or analysis note runs only the analysis again. The existing resume stays until a resume note is given.

### 3. The actions column of the home page's table (F26 home-applications-table)
Asked 2026-11-21, from the conflict check of the next version's tasks.

F26's fourth column is "the row's actions button (open, cancel, try again, edit, paste the text, archive, restore, as the row allows)". F48 builds those actions as separate icon buttons (X, archive), each with an accessible name. The docs don't say whether the column is one button that opens a menu, or the row's buttons side by side.

Options:
1. **(Recommended)** One "⋯" button per row that opens a menu with the row's actions. This follows "the actions button" in your words. The generation in progress above the tabs keeps its visible X.
2. The row's actions side by side as icon buttons (X, try again, edit, archive, …), each with a tooltip and an accessible name.
3. The row's main action as a visible button (such as "Try again"), and the rest in a "⋯" menu.

### 4. Several tabs and the pushed Runs list (F53 runs-list-push)
Asked 2026-11-21. F53 waits for this answer.

Browsers allow at most 6 open connections to one host, shared by all tabs, over HTTP/1.1, which the app's server uses. Suppose each tab holds its own connection for the pushed list, plus the run stream it already holds while it follows a running run. Then three app tabs open while a resume is being written use all 6, and every other request of the app (page loads, buttons) waits and never finishes. In every option below, a dropped connection is opened again after 2 seconds.

Options:
1. **(Recommended)** All the browser's tabs share one connection. One tab holds it and passes each list to the others, and when that tab closes another takes over. This uses only browser features (Web Locks and BroadcastChannel), with no new dependency.
2. One connection per tab, closed while the tab is hidden and opened again when it is shown. This is simpler, but a hidden tab no longer notices a waiting run that ends, so that notification (F38) is lost.
3. One connection per tab, always open. This is the simplest, but the app stalls as described above once 3 or more tabs are open.

### 5. Small choices made while building F51 english-only-resumes
Asked 2026-11-21. F51 is built and committed. These are the choices it made that the docs didn't cover. They are already in the code and in the Notes of `backlog/english-only-resumes.md`.

1. A request that still sends a `language` to a route that starts a run is accepted, and the language is ignored. It is not refused with an error.
2. The resume languages the browser had already stored per application (`resume-language:<id>` in local storage) are left there, unused. No code clears them.
3. The "Resume" card on the application page still names the resume's language, so it now says "English" for every new resume.
4. An older resume written in another language keeps that language for its dates and the page's `lang` attribute, read from "render as they are".

Options:
1. **(Recommended)** Keep all four as built.
2. Change some of them (say which, and how).

### 6. A link that redirected (F47 link-handling-changes, F50 application-uuids)
Asked 2026-11-21, after building F47.

Once a link's fetch works, its row and its `job.md` keep only the final address, after the LinkedIn rewrite and any redirects, and the link as it was typed is dropped. So when a link that redirects (and isn't LinkedIn) is added again, it isn't recognised as the same link: it is fetched again and becomes a second row or application. It is undecided whether the link as typed should also be kept and compared, on the run while it is listed and in `job.md` once the application exists, or whether only the final address counts.

### 7. A saved `job.md` that can't be read during the skip check (F47 link-handling-changes)
Asked 2026-11-21, after building F47.

To skip a link the profile already has, the app reads the `url` of every saved application's `job.md`. When one of those files is invalid (Art. IV.6), its link can't be compared. As built, the links are queued anyway, and the form names the file and its problem in red under "These applications couldn't be checked for the same link:". It is undecided whether that is the behaviour you want, or whether nothing should be queued until the file is fixed.

### 8. Small choices made while building F47 link-handling-changes
Asked 2026-11-21. F47 is built and committed. These are the choices it made that the docs didn't cover; they are in the code now. Do they stand?

1. The error answers to a request without the posting's text and to pasted text without its link: "Paste the posting's text first." and "Give the posting's link with its text: every posting keeps its link."
2. The "Paste text" tab's Link field is now required, with the placeholder "The posting's page, saved with the application". "Generate resume" stays disabled until both the text and the link are filled in, and after a list is sent, until the input changes.
3. The button on a row whose fetch failed was renamed from "Paste the text instead" to "Paste the text", the words the task uses for Indeed rows.
4. A skipped line reads "Line N (link): Skipped: it is already in the Runs list." or "Line N (link): Skipped: it is already saved in application <id>." When both are true, the Runs list is named. When every link is skipped: "Nothing was added: every link is already there."
5. Pasted text isn't checked for the same link; only the links of a list are.
6. LinkedIn links: a trailing slash or a query on `/jobs/view/…` still names the same job, `currentJobId` wins on any `/jobs/…` page, and LinkedIn subdomains count. Links of other sites are the same only when the whole address is.
7. An Indeed row has no steps, is listed with the ended runs (it counts toward the 50 ended runs kept), and the form counts it among the runs added.
8. A failed certificate check shows the existing message "Can't reach the page".

### 9. The main action of each kind of row (F26 home-applications-table)
Asked 2026-11-21, after your answer to question 3.

Each row of the table shows its main action as a visible button, and its other actions in the hamburger menu. The docs don't say which action is the main one for each kind of row. The kinds of row are:
- a link waiting to fetch, or being fetched;
- a run waiting for the model;
- a failed fetch, or an Indeed link that needs its text;
- a failed generation;
- a cancelled run;
- a finished application, in the Ready tab;
- an archived row, in the Archived tab.

The generation in progress sits above the tabs, with its own X.

### 16. A LinkedIn job link for F46's page check (F46 job-posting-details)
Asked 2026-11-21.

F46 reads the title, company and location from a LinkedIn job page's top-card elements. LinkedIn doesn't document its page structure, so the task says to check it on one real public job page, with at most one request, and to write the test fixture by hand from it (the real page is never committed). The docs don't name the page. Please give a public LinkedIn job link (`https://www.linkedin.com/jobs/view/…`) to use for that one request. Everything else in F46 is built meanwhile.

### 23. The main action of an Indeed row (F26 home-applications-table)
Asked 2026-11-21, after your answers to questions 1 and 9.

Answer 9 makes "try again" the main action of "a failed fetch, or an Indeed link that needs its text". Answer 1 says that without the browser extension, an Indeed row offers only "Paste the text" and the archive button, with no "Try again". The extension moved to the future version, so in this version no Indeed row has "Try again". It is undecided what an Indeed row's main action is until the extension exists.

### 24. What "View PDF" does (F26 home-applications-table)
Asked 2026-11-21, after your answer to question 9.

Answer 9 makes "view PDF" the main action of a finished application and of an archived row. In this version the app saves no PDF: the resume is printed to PDF through the browser's print dialog on the application page (Art. V.9), and one-click PDF (F23) is in the future version. Printing is also blocked while a resume has undismissed verification failures, implied skills still pending, or a model review older than the last edit (Art. VI.7), which is the case for every resume still in `draft`. It is undecided what "View PDF" opens, and what it does for a finished application whose resume can't be printed yet.

### 25. The main action of an archived row that never finished (F26 home-applications-table)
Asked 2026-11-21, after your answer to question 9.

The Archived tab holds finished applications, but also cancelled and failed rows. A row that never finished has no resume, so there is no PDF to view. It is undecided what main action such a row shows.

### 31. A second request for the LinkedIn page (F46 job-posting-details)
Asked 2026-11-21, after F46's one request to the link from question 16.

F46 says to check LinkedIn's page structure "on one real public job page (at most one request)". The one request to `https://www.linkedin.com/jobs/view/4488373441/` answered with a redirect (301, empty body) to `https://ie.linkedin.com/jobs/view/partner-solutions-engineer-at-google-4488373441`. LinkedIn sends its `www` job pages to a country subdomain, and the app itself follows that redirect when it fetches such a link. Without the page's content, the top-card classes, the job-criteria list and whether the page holds `JobPosting` data can't be seen, so the LinkedIn part of F46 isn't built. It is undecided whether F46 may make one more request, to the address LinkedIn redirected to.

### 32. What "cancel" does on an Indeed row (F26 home-applications-table, F48 runs-list-changes)
Asked 2026-11-22, after your answer to question 23.

F48 built rows whose fetch failed, Indeed rows included, without an X, because a failed row can't be cancelled (decided 2026-11-17: "If it failed, we cant cancel, so no X button. Just delete or retry."). Answer 23 makes "cancel" the main action of an Indeed row while no extension exists. It is undecided what cancelling an Indeed row does. It could become a cancelled row that stays listed with "Paste the text". Or it could remove the link the way the X on a link in the fetch queue does, deleting its folder.

### 33. Deleting an archived row that never finished (F26 home-applications-table)
Asked 2026-11-22, after your answer to question 25.

Archiving was chosen instead of deleting, so that "nothing is deleted, so no confirmation box is needed" (decision 9). Answer 25 adds "Delete" as the main action of an archived row that never finished. Art. IV.8 says the app must not delete a user file without explicit confirmation in the UI. It is undecided whether Delete asks for confirmation in a dialog, or whether the click itself is the confirmation, as for the X on a link being fetched (F50). It is also undecided what it deletes: the application's whole folder (`job.md`, and any `analysis.md`, `resume.md`, `verification.md` and `archive/`), or something less.

### 41. Files you edit outside the app, and the pushed list (F53, built)
Asked 2026-12-17, after building F53.

Before F53, the sidebar read the list every 2 seconds, so a change you made to an application's files in your editor (for example `resume.md`'s `status`, or a deleted application folder) showed in the sidebar within 2 seconds. Now the server pushes the list when a run changes it and when the app itself writes the profile's files. A change made outside the app shows only at the next of those, or when the page is reloaded. Making it show at once would mean the server watching the profiles folder for changes. It is undecided whether edits made outside the app must show in the open pages by themselves, or whether a reload is enough.

Answered 2026-12-18 in the chat: no folder watching, since the files are temporary until the data moves into a database. Recorded in decision 51.

<!--
Format for a new question (numbered, no options, never erased once answered):

### <number>. <descriptive title> (<task>)
Asked <date>.
<what is undecided and why it matters, with a descriptive explanation>
-->
