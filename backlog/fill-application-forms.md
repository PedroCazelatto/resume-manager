---
title: Fill job application forms through the browser extension
id: F77
version: next version
reported: 2026-12-09
---

**Not ready to build:** a big feature, to be planned with the user in a session of its own (decided 2026-12-09). This file holds what is known so far and the questions that planning must answer (Art. X.5).

## Problem

Applying for a job means filling its application form by hand: the same name, contact details, work history, education and answers, again for every job. The user wants the app's browser extension to read an application form and fill it in automatically from their profile.

In the user's words (2026-12-16): "I need a Chrome extension to make the model read the web page that I'm in and fill all the inputs for an application. At first, it doesn't need to click on any buttons, but this will be a sub-feature after the input filling works. It always need to follow all the information on my profile."

## What is known

- Scope of this task (decided 2026-12-16): the model reads the page the user is on and fills all its inputs. It clicks no buttons. Clicking buttons is a separate task, F78 (Click an application form's buttons through the browser extension, `backlog/click-form-buttons.md`), built after input filling works.
- Every answer follows the information in the user's profile (decided 2026-12-16).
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

1. The model reads the page the user is on (decided 2026-12-16). Does it work on any site, or only on some (LinkedIn Easy Apply, Indeed, Workday, Greenhouse, Lever, others), and which forms does the user check it on first?
2. How does the user start it on the page they are on (the extension's toolbar button, a shortcut, …), and how is the profile chosen?
3. Does filling use an application the app already holds for this job (its posting and tailored resume), or only the profile? If an application is used, how is it matched to the page?
4. What fills each kind of field: profile data as written (name, email, phone, links), the application's tailored resume (as text, or the PDF uploaded, which needs a saved PDF, F23 (One-click PDF)), or the model, for free-text questions?
5. "All the inputs": text fields, drop-downs, radio buttons, checkboxes and file uploads? What happens to a field that already holds a value (left alone, or replaced)?
6. How does the user review the answers before they go into the page, and change them?
7. Are the answers saved in the application's folder (Art. IV), so the user knows what was sent?
8. The user asked for a Chrome extension for this task (2026-12-16). Is it built here, with F45 adding Indeed reading to it later, or is F45 built first?
9. What happens with fields the profile can't answer (salary expectations, notice period, visa questions, diversity questions)?

## Depends on

- F45 (Read Indeed links through a browser extension), or its extension part: to settle in planning.

## Decisions

- Decided 2026-12-09 (the user): "We should use the app extension to read application forms and fill them automatically for me." It needs careful planning, in another session.
- Decided 2026-12-16 (the user): "I need a Chrome extension to make the model read the web page that I'm in and fill all the inputs for an application."
- Decided 2026-12-16 (the user): "At first, it doesn't need to click on any buttons, but this will be a sub-feature after the input filling works." Button clicking is F78 (Click an application form's buttons through the browser extension).
- Decided 2026-12-16 (the user): "It always need to follow all the information on my profile."
- Decided 2026-12-17 (the user): moved to the next version, with F45, F53 and F77, planned with the user before any of them is built.
