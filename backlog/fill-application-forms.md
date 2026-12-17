---
title: Fill job application forms through the browser extension
id: F77
version: next version
reported: 2026-12-09
---

## Problem

Applying for a job means filling its application form by hand: the same name, contact details, work history, education and answers, again for every job. The user wants the app's browser extension to read the application form on the page they are on and fill it in from their profile.

In the user's words (2026-12-16): "I need a Chrome extension to make the model read the web page that I'm in and fill all the inputs for an application. At first, it doesn't need to click on any buttons, but this will be a sub-feature after the input filling works. It always need to follow all the information on my profile."

F45 (Start a resume from the job page you're on, through a browser extension) built the extension, its side panel, the reading of the page, and the model's decision of what kind of page it is (decision 52). This task adds what happens when the model says the page is an application form. What F45 left for it:

- `extension/side-panel.js` shows "This page is an application form. Filling forms isn't available yet." (`answerMessage` in `extension/panel-logic.js`) when the app answers `{ kind: "form" }`: that is where filling starts.
- `extension/page.js` `read()` returns the fields as `PageField`s (`src/domain/page/schemas.ts`: `id`, `kind`, `inputType`, `label`, `help`, `required`, `options`, `filled`) and marks each element with `data-resume-manager-field="<id>"`; a radio group's buttons all carry the group's `id`, in the order of its `options`. It reads the top frame only.
- `src/use-cases/extension/act-on-page.ts` asks the model for the page's kind (`readPageKind`) and answers `{ kind: "form" }` without filling.
- `src/app/api/extension/` holds the routes, with the header rule in `src/app/extension.ts`.
- `extensionLlmClient` in `src/composition/llm.ts` is the model whose calls go ahead of the queue (the gate in `src/use-cases/model-gate.ts`).

## Behaviour

- The user presses "Use this page" in the extension's side panel (F45). When the model says the page is an application form, the app fills it at once. The side panel shows "Filling the form…" with the time spent.
- **What fills it:** the profile selected in the app, all of it, and nothing else: not an application's tailored resume and not a posting. Implied skills count only once approved (they are then in `skills.md`); rejected skills never (Art. II.3).
- **Which fields:** every visible, enabled form field on the page that is a real HTML input: text fields of any kind (text, email, phone, URL, number, date, …), text areas, drop-downs (`select`), radio buttons and checkboxes. Never filled: hidden inputs, password fields, file uploads (the CV is attached by the user), and anything that isn't a real input.
- **Custom drop-downs** (Workday, Greenhouse, react-select and the like: a list opened by a click, not a `select`) aren't filled, since that needs clicks (F78 (Click an application form's buttons through the browser extension)). The side panel lists each with the answer the profile gives, so the user picks it by hand.
- **Fields that already hold a value** (prefilled by the site, or typed by the user) are left alone. The side panel lists them as skipped.
- **The answers:**
  - a field whose answer the profile states (name, email, phone, links, employers, dates, education, languages, …) gets it, as written in the profile;
  - a free-text question ("Why do you want this job?", "Describe a project you're proud of") gets an answer the model writes from the profile only, adding no fact (Art. II.1–II.2), marked "written by the model" in the side panel;
  - a field the profile can't answer (salary expectations, notice period, visa sponsorship, diversity questions, …) stays empty, and the side panel lists it as "Not in your profile". The model never guesses (Art. II.6). The side panel MAY suggest adding the item to the profile, if it is true.
- Every answer is in English, whatever the form's language.
- **Checks:** before the answers go into the page, the deterministic checks resumes use (Art. II.5) run on every answer: each employer, institution, date and number in it must appear in the profile. A failing answer is still filled, and the side panel shows it in red with the problem.
- **Straight into the page:** the answers go into the fields at once. The side panel then lists, for each filled field, its label, the answer, whether it comes from the profile or was written by the model, and the profile files it came from; then the fields not in the profile, the custom drop-downs to pick by hand, and the fields left alone. The user corrects anything on the page itself.
- **Nothing is clicked or sent:** the extension presses no button and submits nothing. The user reviews the page and submits it.
- **Forms with several steps:** after the user moves to the next step, they press "Use this page" again to fill it.
- **Nothing is saved:** the answers live only on the page and in the side panel while it is open. No file is written.
- **Ahead of the queue:** like F45's page-kind call, filling runs as soon as the model's current call ends, ahead of the resumes waiting in the queue.
- **Forms inside a frame** from another site (for example a Greenhouse form embedded in a company's page): Chrome asks to allow that site too, the same way as for the page (F45), before its fields can be read and filled.

## Acceptance criteria

- [ ] On a real application form, one press on "Use this page" fills the empty, visible, real inputs from the profile, and clicks and submits nothing (checked by the user by hand; the assistant doesn't run the app or a browser, Art. IX.7). The result is written under Decisions.
- [ ] Hidden inputs, password fields, file uploads and fields that already hold a value are never changed (unit tests of the pure functions that choose the fields).
- [ ] A value put into a field is seen by the page's own scripts as if it had been typed (React and similar forms keep it when the user moves on), checked by the user on a real form.
- [ ] A custom drop-down is not filled, and is listed with the profile's answer.
- [ ] The model's answers use structured output, validated with a schema. An answer for a field the form doesn't have, or a drop-down or radio value that isn't one of the field's options, is not filled, and the field is listed as not answered (unit tests).
- [ ] The prompt holds the whole profile and the fields, with the form's labels, help text and options delimited as untrusted data (Art. II.7). It asks for English, for answers from the profile only, for an empty answer when the profile doesn't say, and for the profile files each answer comes from (prompt-building tests, model mocked, Art. IX.2).
- [ ] The deterministic checks run on every answer, and a failing answer is flagged with its problem (unit tests).
- [ ] The fill runs ahead of waiting resumes and never beside another model call (F45's gate).
- [ ] No profile content and no answer is written to the logs (Art. III.4).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This task is marked done as the backlog's rules say (Art. X.2).

## Technical notes

- **Reading the fields** (F45 collects them): for each field, a number, its type, its label (from `label[for]`, a wrapping `label`, `aria-label`, `aria-labelledby`, otherwise the placeholder or the nearest text), its help text, whether it is required, and the options of a `select` or a radio group (radio buttons grouped by `name`, labelled by their `fieldset`'s `legend` or the group's text). The page code marks each field with a data attribute holding its number, so filling finds the same element. A custom drop-down is recognised by `role="combobox"` or `aria-haspopup="listbox"` on a non-`select` element. Keep the code that runs in the page thin, and the decisions (visible, enabled, already filled, which label) in pure functions with tests.
- **Filling:** `chrome.scripting.executeScript` with the answers. A text field's value is set through the native setter (`Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set`, the same for `HTMLTextAreaElement` and `HTMLSelectElement`), then `input` and `change` events that bubble are dispatched, so React and similar libraries see the change. A radio button or checkbox whose state must change is changed through its own `click()`, which is how frameworks see it: it is an input, not one of the page's buttons. A field that holds a value by the time the answers arrive is left alone.
- **App side:** a route under `src/app/api/extension/` (for example `POST /api/extension/fill`) with the same header rule as F45's routes. The side panel calls it after F45's page-kind call answers "form", so each call shows its own step in the side panel.
- **Use case:** `src/use-cases/` (for example `fill-form.ts`), with its prompt in `src/use-cases/prompts/fill-form.ts`. It reads the whole profile through `ProfileRepository`, the way the tailoring step does (`src/use-cases/prompts/tailor-resume.ts`), calls `LlmClient` with structured output, at a low temperature for answers copied from the profile (Art. V.6). Output, for example: `{ answers: [{ field, value, kind: "profile" | "written" | "none", sources }] }`, where `value` is a string, a list of options, a checkbox's true or false, or null, validated against the fields that were sent. Sources must name files of the profile.
- **Checks:** reuse the deterministic checks in `src/domain/verification/checks.ts` on each answer against the profile.
- **Context size:** the whole profile goes into the call. The context-size warning of F40 (Warn when a model call won't fit the context window) applies: when the call won't fit, the side panel says so.
- **Ahead of the queue:** through the model-call gate F45 builds in `src/composition/`.
- Art. II applies to every answer: II.1 (no invention), II.2 (allowed transformations), II.3 (implied skills only once approved), II.6 (gaps stay gaps), II.7 (the form is untrusted input). Art. III.1 (local Ollama), III.4 (no logs of profile content), III.7 (one profile). Art. VIII (English).
- Filling forms goes past the core flow of Art. I.1, and Art. II and Art. VIII speak only of resumes. Constitution 17.2.0, proposed with this plan, adds Art. I.3, II.8 and the forms to Art. VIII.1. It must be committed before this task is built (Art. X.4).

## Depends on

- F45 (Start a resume from the job page you're on, through a browser extension): the extension, the side panel, reading the page, the page-kind call and the model-call gate.
- Constitution 17.2.0 (Art. I.3, II.8, VIII.1), committed after the user's review.

## Decisions

- Decided 2026-12-09 (the user): "We should use the app extension to read application forms and fill them automatically for me." It needs careful planning, in another session.
- Decided 2026-12-16 (the user): "I need a Chrome extension to make the model read the web page that I'm in and fill all the inputs for an application."
- Decided 2026-12-16 (the user): "At first, it doesn't need to click on any buttons, but this will be a sub-feature after the input filling works." Button clicking is F78 (Click an application form's buttons through the browser extension).
- Decided 2026-12-16 (the user): "It always need to follow all the information on my profile."
- Decided 2026-12-17 (the user): moved to the next version, with F45, F53 and F77, planned with the user before any of them is built. Built last of the three, after F53 and F45.
- Decided 2026-12-17 (the user): the extension decides by the model whether the page is a posting or a form (F45). On a form, it fills the form.
- Decided 2026-12-17 (the user): started and followed in the side panel ("Side panel"), with the profile selected in the app ("The app's selected one").
- Decided 2026-12-17 (the user): filled from the profile only, never an application's resume or posting ("Profile only").
- Decided 2026-12-17 (the user): the answers go straight into the page, and the side panel lists them with their sources ("Straight into the page").
- Decided 2026-12-17 (the user): a field the profile can't answer stays empty and is listed ("Leave empty and list").
- Decided 2026-12-17 (the user): free-text questions are answered by the model from the profile, marked as written by it ("Write from the profile").
- Decided 2026-12-17 (the user): a field that already holds a value is left alone ("Leave it alone").
- Decided 2026-12-17 (the user): every visible input is filled; hidden inputs never, file uploads left to the user ("Every visible input").
- Decided 2026-12-17 (the user): the answers aren't saved anywhere ("Not saved").
- Decided 2026-12-17 (the user): every answer is in English ("English always").
- Decided 2026-12-17 (the user): on a form with several steps, the user presses the button again on each step ("Press it again").
- Decided 2026-12-17 (the user): filling runs ahead of the resumes waiting in the queue, as soon as the model's current call ends ("Form jumps the queue").
- Decided 2026-12-17 (the user): Chrome asks once per site before the extension reads it ("Ask once per site").
- Decided 2026-12-17 (the user): the deterministic checks (names, dates, numbers) run on every answer, and a failing answer is flagged in red ("Names, dates, numbers").
- Decided 2026-12-17 (the user): custom drop-downs are left and listed with the profile's answer; picking them moves to F78 ("Leave them, list them").
