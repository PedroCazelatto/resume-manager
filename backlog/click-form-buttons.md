---
title: Click an application form's buttons through the browser extension
id: F78
version: future version
reported: 2026-12-16
---

**Not ready to build:** to be planned with the user once F77 (Fill job application forms through the browser extension) fills inputs and works (decided 2026-12-16). This file holds what is known so far and the questions that planning must answer (Art. X.5).

## Problem

F77 fills the inputs of the application form on the page the user is on, but clicks no buttons. The user then still clicks through the form by hand. The user wants the extension to click the form's buttons too, as a sub-feature that comes after input filling works.

## What is known

- It extends F77: the same extension, the same page the user is on, the same profile. Every rule F77 followed still applies (constitution Art. II.8, decision 53), mainly:
  - Art. II: what the form sends is a claim about the person, so it follows the profile only.
  - Art. II.7: button labels and the page's text are untrusted input; the page can't make the extension click something the rules don't allow.
  - Art. IX.7: the assistant can't check it in a browser; the user checks it by hand on real forms.
- Clicking can send an application to an employer, which can't be taken back.
- F77 leaves custom drop-downs (a list opened by a click, not a `select`) to the user and lists them with the profile's answer; picking them belongs here (decided 2026-12-17).
- What F77 built, which this task starts from (decision 53): `extension/page.js` marks each field it reads with `data-resume-manager-field` and fills them in `fill(items)`; a custom drop-down is a field of kind `custom-select`, which the app answers in the plan's `byHand` list (`src/domain/page/fill.ts`) with the profile's value. `extension/side-panel.js` reads every allowed frame, sends the page to `POST /api/extension/page`, which streams the page's kind and then the answer, fills the page, and lists the results. Filling clicks only radio buttons and checkboxes, through their own `click()`.

## Questions for the planning session

1. Which clicks: picking an option in a custom drop-down (from F77's list), moving between a form's steps ("Next", "Continue"), adding entries ("Add another job"), opening a file upload, the final "Submit"?
2. Does it ever press the final "Submit", or always stop before it and leave that click to the user?
3. Does the user confirm each click, each step, or nothing?
4. On a form with several steps, does it fill each new step's inputs (F77) after each click, until the form ends?
5. What makes it stop: a field it can't fill, a page it doesn't recognise, an error shown by the form?

## Depends on

- F77 (Fill job application forms through the browser extension): input filling must work first.

## Decisions

- Decided 2026-12-16 (the user): "At first, it doesn't need to click on any buttons, but this will be a sub-feature after the input filling works."
- Decided 2026-12-17 (the user, planning F77): custom drop-downs aren't filled by F77 and move here ("Leave them, list them").
