---
title: Start a resume from the job page you're on, through a browser extension
id: F45
version: next version
reported: 2026-11-15
---

## Problem

Starting a resume today means copying the posting's text and its link into "New resume" by hand (F61 (Turn fetching off, and start a resume from a posting's text)). Fetching links is off, and Indeed blocks every request the app's server can make anyway. The user wants a Chrome extension that works on the page they are on: "The extension now will be used to fill the application, that is the main goal. If there is no application form and the posting just expects a PDF, them the model will start generating the PDF. If it expects a filled form, them the model must fill the form." (2026-12-17).

This task builds the extension and the first half of that: reading the page, the model deciding what kind of page it is, and starting a resume from a posting. Filling a form is F77 (Fill job application forms through the browser extension, `backlog/fill-application-forms.md`), built after this task.

## Behaviour

- A Chrome extension, installed once by hand. Its toolbar button opens Chrome's side panel next to the page. The side panel stays open while the user works on the page.
- The side panel shows:
  - whether Resume Manager answers at its address (`http://localhost:3000` by default, changeable in the side panel and remembered by the extension); when it doesn't: "Resume Manager isn't running at <address>.";
  - the profile selected in the app, by name ("No profile is selected in Resume Manager." when there is none; the profile is switched in the app);
  - a "Use this page" button, and below it what happened.
- The first time the user presses "Use this page" on a site, Chrome asks to allow the extension on that site. Other sites stay unreadable until allowed. If the user refuses, the side panel says the extension can't read this site until it is allowed.
- Pressing "Use this page" reads the active tab: its address, its title, the visible text of its main area (the `main` element or `[role="main"]`), otherwise of the whole page, and a description of its visible form fields (used by F77). The text keeps the job's title, company and location above the description, and has no length limit.
- A page whose title shows a security check or a block ("Security Check", "Blocked", "Just a moment") is never used: the side panel says "The site is showing a security check: pass it, then press again." No model call is made.
- Otherwise the app asks the model what the page is: a job posting without an application form, an application form, or neither. While it works, the side panel shows "Reading the page…" with the time spent. This call doesn't wait for the resumes in the queue: it runs as soon as the model's current call ends, ahead of the waiting resumes.
- **A posting without a form:** the app starts a resume from the page's text and address exactly as "New resume" does, so one application per link (decision 14), `source` from the link (decision 4) and the queue (decision 2) all apply. The side panel says "Added to the list of resumes.", or the reason it was refused. When the resume is done, the user opens it in the app and prints the PDF as today ("View PDF", then "Print / Save as PDF").
- **An application form:** F77 fills it. Until F77 is built, the side panel says "This page is an application form. Filling forms isn't available yet."
- **Neither:** the side panel says "This page doesn't look like a job posting or an application form." Nothing starts.

## Acceptance criteria

- [ ] On an Indeed job page in the user's own browser, one press on "Use this page" starts or queues a resume whose `job.md` holds that page's text and address, with `source: Indeed`, and no other action by the user.
- [ ] The same works on a LinkedIn job page while logged in.
- [ ] A page the model calls an application form, or neither, starts nothing and says so.
- [ ] A security-check page is detected by its title and never sent to the model or used as a posting.
- [ ] The extension reads a page only when the user presses "Use this page", only on sites the user allowed, and sends what it read only to the app's address. It makes no other request.
- [ ] The app's routes for the extension refuse a request without the extension's header (unit tests), so no website can call them.
- [ ] The page-kind call uses structured output validated against a schema, delimits the page's text as untrusted data (Art. II.7), and is tested with the model mocked (Art. IX.2).
- [ ] The page-kind call runs ahead of waiting resumes, and never beside another model call (unit test).
- [ ] Picking the text, detecting a security check and describing the form fields are pure functions with unit tests.
- [ ] The user checks the extension by hand on a real Indeed job page and a real LinkedIn job page (the assistant doesn't run the app or a browser, Art. IX.7), and the result is written under Decisions. If it works on Indeed, F44 (Send a posting from your browser with a bookmarklet) is deleted from the backlog (decided 2026-11-15).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This task is marked done as the backlog's rules say (Art. X.2).

## Technical notes

- **Extension:** a Manifest V3 extension in a new top-level folder `extension/`, plain JavaScript with no build step, loaded unpacked through `chrome://extensions`. It is not published to a store. The README says how to install it (the user reviews README changes before they are committed, Art. XI.5).
- **Manifest:** permissions `sidePanel`, `scripting` and `storage`; `host_permissions` for the app only (`http://localhost/*`, `http://127.0.0.1/*`); `optional_host_permissions` for `http://*/*` and `https://*/*`, requested for the active tab's origin with `chrome.permissions.request` on the click of "Use this page" (it needs the user's click). The service worker calls `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`. The side panel finds the active tab with `chrome.tabs.query({ active: true, currentWindow: true })`. If Chrome hides the tab's address before the site is allowed, the `tabs` permission is needed: check it by hand and write the result here.
- **Reading the page:** `chrome.scripting.executeScript` on the active tab returns the address, title, picked text and field descriptions. Keep the code that runs in the page thin: it collects plain data, and pure functions decide what is visible, which text to pick and how to describe a field. The Vitest environment is `node`, with no DOM library; adding one (jsdom, happy-dom) needs the user's OK (Art. IX.4).
- **App side:** routes under `src/app/api/extension/` (for example `GET /api/extension/status` for the selected profile's name, and `POST /api/extension/page` for what was read). The side panel calls them with `fetch` and a custom header (for example `X-Resume-Manager: extension`). A web page that tries the same request needs a CORS preflight, which the app never approves, so no website can call these routes; the extension can, through its host permission for the app. Each route refuses a request without the header. The profile comes from the app's cookie (`SameSite=Lax`, set in `src/app/profiles.ts`): check by hand that Chrome sends it with the side panel's requests. If it doesn't, stop and bring it back.
- **Page kind:** a use case with its prompt in `src/use-cases/prompts/` (for example `page-kind.ts`), through `LlmClient` with structured output `{ kind: "posting" | "form" | "other" }`, validated with a schema, at a low temperature (Art. V.6). It gets the page's title, address, text and field descriptions, delimited as untrusted data (Art. II.7). It gets nothing from the profile.
- **Ahead of the queue:** decision 2 (one run at a time) stays: no resume starts beside another. Model calls go through one gate, built in `src/composition/` around the `LlmClient`, that lets one call through at a time and lets the extension's calls go first. So an extension call runs as soon as the current model call ends, between a running resume's steps if one is running. The time a resume's step waits behind an extension call counts in that step's time (decision 39). F77's form filling uses the same gate.
- **Starting the resume:** the same use case `POST /api/applications` uses for a posting's text and link (`readNewRunStart` in `src/domain/posting/start.ts`, `enqueuePasted` in `src/app/run.ts`). Whether the text was pasted or read by the extension makes no difference (decision 4).
- **Tests:** the extension's pure functions sit in plain JavaScript files inside `extension/`, tested by Vitest: add `extension/**/*.test.ts` to the `include` list in `vitest.config.mts`. Make sure `npm run lint` covers `extension/`.
- Art. III.2: the app itself makes no new outbound request. The extension reads a page the user opened, when the user presses the button, and sends it only to the app. Art. III.4: no page text in the logs. Art. V.10: no headless browser; the reading happens in the user's own browser.
- No rule forbids the extension: it serves the core flow (Art. I), and the app makes no new outbound request (Art. III.2). Constitution 17.2.0, proposed with this plan, describes it (Art. I.3, III.2, III.6, V.11). It doesn't block this task.

## Depends on

- F61 (Turn fetching off, and start a resume from a posting's text): starting a resume from a text and its link.
- F46 (Job posting details: title, company, source and more): `source` as the platform's name.
- F42 (Queue runs and track them on the server).
- F53 (Push the resume list and the run's progress over a WebSocket instead of polling), built before this task (decided 2026-12-17), so the list shows the new resume at once.

## Decisions

- Checked 2026-11-15: Indeed answers 403 "Security Check" or "Blocked" to a plain request and to an undisguised headless Chrome. No official API for individuals was found.
- Decided 2026-11-15: if the extension works on Indeed, delete the bookmarklet task, F44 (Send a posting from your browser with a bookmarklet), `backlog/indeed-postings.md`.
- Decided 2026-11-15: whatever sends a posting, it goes to the queue when a run is already working.
- Decided 2026-11-17: `source` names the platform ("LinkedIn", "Indeed" or another), not how the text arrived, so the extension needs no way to tell its text from pasted text.
- Decided 2026-12-17 (the user): moved to the next version, with F45, F53 and F77, planned with the user before any of them is built.
- Decided 2026-12-17 (the user): the extension works on the page the user is on: "The extension now will be used to fill the application, that is the main goal. If there is no application form and the posting just expects a PDF, them the model will start generating the PDF. If it expects a filled form, them the model must fill the form." This replaces the earlier plan, where the user pasted Indeed links in the app and the extension read each one in a background tab. The earlier decisions about Indeed rows, "Try again" and background tabs (2026-11-15 to 2026-11-28) no longer apply; git history keeps them.
- Decided 2026-12-17 (the user): the model decides what kind of page it is ("The model decides").
- Decided 2026-12-17 (the user): when a resume started this way is done, its PDF is printed from the app as today ("Print it from the app").
- Decided 2026-12-17 (the user): the side panel, opened by the extension's toolbar button, is where the user starts it and follows it ("Side panel").
- Decided 2026-12-17 (the user): the extension uses the profile selected in the app ("The app's selected one").
- Decided 2026-12-17 (the user): the extension's model calls go ahead of the resumes waiting in the queue, as soon as the current model call ends ("Form jumps the queue").
- Decided 2026-12-17 (the user): Chrome asks once per site before the extension can read it ("Ask once per site").
- Decided 2026-12-17 (the user): built after F53 and before F77.
