---
title: Fill job application forms through the browser extension
id: F77
version: future version
reported: 2026-12-09
---

**Not ready to build:** a big feature, to be planned with the user in a session of its own (decided 2026-12-09). This file holds what is known so far and the questions that planning must answer (Art. X.5).

## Problem

Applying for a job means filling its application form by hand: the same name, contact details, work history, education and answers, again for every job. The user wants the app's browser extension to read an application form and fill it in automatically from their profile.

## What is known

- The browser extension is planned in F45 (Read Indeed links through a browser extension, `backlog/browser-extension.md`): a Manifest V3 extension in `extension/`, loaded unpacked in the user's own Chromium browser, which talks to the local app through a content script on the app's pages. This feature would build on it.
- Rules the plan must respect, or amend first (Art. X.4):
  - Art. I: the core flow ends when the tailored resume is saved in the application history, and every feature serves that flow (Art. I.2). Filling forms goes one step further, so the plan likely needs an amendment of Art. I.
  - Art. II: every answer put into a form is a claim about the person. Only what the profile states (Art. II.1), implied skills only once approved (Art. II.3), gaps stay gaps (Art. II.6). A question the profile can't answer goes to the user, never to a guess.
  - Art. II.7: the form's labels, questions and help text are untrusted input, like a posting.
  - Art. III: the model is the local Ollama (III.1); the app itself makes no new outbound requests (III.2): the extension types into a page the user opened, in their own browser; nothing of the profile goes into logs (III.4); one profile at a time (III.7).
  - Art. V.10: no headless browser on the server; the work happens in the user's browser, started by the user.
  - Art. IX.7: the assistant can't check it in a browser; the user checks it by hand on real forms.
- Out of scope today: cover letters (`backlog/index.md`), which a form's free-text questions may come close to.

## Questions for the planning session

1. Which forms first: LinkedIn Easy Apply, Indeed, Workday, Greenhouse, Lever, others?
2. Does it ever submit a form, or only fill it and leave reviewing and submitting to the user?
3. What fills each kind of field: profile data as written (name, email, phone, links), the application's tailored resume (as text, or the PDF uploaded, which needs a saved PDF, F23 (One-click PDF)), or the model, for free-text questions?
4. How does the user review the answers before they go into the page, and change them?
5. Are the answers saved in the application's folder (Art. IV), so the user knows what was sent?
6. Is F45 built first, or is the extension built as part of this task?
7. What happens with fields the profile can't answer (salary expectations, notice period, visa questions, diversity questions)?

## Depends on

- F45 (Read Indeed links through a browser extension), or its extension part: to settle in planning.

## Decisions

- Decided 2026-12-09 (the user): "We should use the app extension to read application forms and fill them automatically for me." It needs careful planning, in another session.
