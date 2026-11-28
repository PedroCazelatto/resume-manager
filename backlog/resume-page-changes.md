---
title: Resume page changes
id: F60
version: next version
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28, about a resume's page and the status light:

1. "On the Fit/Gap analysis, add an 'i' button that shows a tooltip on hover to hide all the sources."
2. "Use a blue color on the status light to show that an application is awaiting for my input."
3. "I didn't understand the verification section of an application."
4. "Remove the card that just says the language and the status, it's redundant."
5. "Use colors on the 'Approve' and 'Reject' buttons of skills."
6. "Remove the 'View PDF' button if it is locked."

## Behaviour

- **Fit/gap sources behind an 'i'.** The "Why" cell of each requirement no longer shows its source files. An 'i' icon button after the requirement's note shows them in a tooltip, on hover and on keyboard focus, one path per line. A requirement without sources has no 'i'.
- **Blue status light for "awaiting your input".** The states `needs the posting's text` (today amber) and `draft` (today green: a finished resume with implied skills or failed checks left to review) show a blue light, wherever the light shows (the sidebar card, the top area). The other states keep their colours: `ready` and `running` green, `failed` and `has problems` red, the waiting and cancelled states grey.
- **The verification section, labelled and in plain words.** Each failed check reads:
  - `Problem: …` (what is wrong), then `In the resume: …` (the resume's text that was checked), then `Check: Names, dates and numbers` or `Check: Model review`, then `Where: …`.
  - `Where` names the place in plain words, with the resume's own text in place of numbers:
    - `summary` → `Summary`;
    - `skills[g].items[i]` → `Skills, <the group's category>, <the item>` (e.g. `Skills, Frameworks, Django`);
    - an experience item → `Experience, <role> · <company>`; education → `Education, <degree> · <institution>`; a project, certification or language → its section and its `name`; an extra → its type's name (`Volunteering`, `Award`, `Publication`, `Interest`, `Availability`, `Other`) and its `title`;
    - a bullet adds `, bullet <n>` counted from 1; a field adds `, <the field, readable and lowercase>` (e.g. `Education, Bachelor of Science · Universidade de São Paulo, institution`; `Projects, Open Invoice, start`).
    - the contact block → `Contact, <field>` (`Contact, phone`, `Contact, work authorisation`); `summary_sources` → `Summary, sources`; a skills group's `category` → `Skills, <category>, category`; an item's `sources` → `<section>, <item>, sources` (e.g. `Languages, Spanish, sources`).
  - The rest of the section stays as it is: the count of open checks, the model's name, the warning when the model review is out of date, and the Dismiss and Restore buttons.
- **No "Resume" card.** The card on a resume's page that shows only "Resume", the resume's language and its status goes. The status stays in the top area and on the sidebar card.
- **Coloured Approve and Reject.** On each implied skill, "Approve" is tinted green (a light green background with green text) and "Reject" tinted red, as the app's existing red `destructive` buttons are. A button that is disabled, because the skill already has that decision, keeps its colour, dimmed.
- **No locked View PDF.** The top area shows "View PDF" only when the resume can be printed. While it can't, there is no button and no text in its place; the editor's disabled "Print / Save as PDF" still says why.

## Acceptance criteria

- [ ] Each fit/gap requirement with sources has an 'i' whose tooltip lists them, on hover and on focus; no source path shows in the table.
- [ ] `needs the posting's text` and `draft` show a blue light; the other states keep their colours.
- [ ] Each failed check shows the four labelled lines, and `Where` follows the wording above for every kind of path the checks give.
- [ ] The "Resume" card is gone.
- [ ] Approve is tinted green and Reject tinted red, in light and dark mode.
- [ ] "View PDF" is absent while the resume can't be printed, and present once it can.
- [ ] Tests cover, with `example-profiles/` or fictional data only (Art. III.5): the blue states, the plain wording of every kind of path (summary, skills, each section, bullets, fields, an extra, a path whose item the resume no longer has), and the card offering no View PDF while printing is blocked.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass. The user checks the running app (Art. IX.7).
- [ ] This task is marked done as the backlog's rules say (Art. X.2), and `backlog/index.md` is updated.

## Technical notes

- Tooltip: the `Tooltip` of `@base-ui/react`, already a dependency, as a shadcn/ui component in `src/components/ui/tooltip.tsx` (Art. IX.4: no new package). The 'i' icon comes through `src/components/icon.tsx` (decision 10). The table is `src/components/analysis-view.tsx`.
- Blue: a new `blue` tone in `CardTone` (`src/domain/job-application/resume-list.ts`, `deriveCard`) and in `src/components/status-ball.tsx`.
- The plain wording of a path is worked out in `src/domain/verification/` (pure, tested), from the path and the resume's content; `src/components/verification-view.tsx` shows it. The paths come from `src/domain/verification/claims.ts` and `checks.ts`.
- A path whose item the resume no longer has, as after an edit that removed it, keeps the section's name and counts its items from 1 instead of naming them (e.g. `Experience, item 3, bullet 2`).
- The Resume card is the `SectionCard title="Resume"` in `src/app/applications/[id]/page.tsx`.
- Approve and Reject: `src/components/resume-view.tsx` (`InferenceList`), with the `Button` of `src/components/ui/button.tsx`.
- View PDF: `src/components/resume-top.tsx`, and whether the card offers it, `deriveCard`.

## Depends on

- F12 fit/gap analysis, F15 and F17 verification, F16 implied skills approval, F55 sidebar resume list (the cards, the light and the top area). All implemented.

## Rules it follows

- Art. II.3, II.5 (implied skills and failed checks stay the user's to decide), III.5, VI.7 (a resume that can't be printed doesn't open as a PDF), IX.4, IX.7.

## Notes

- Decided 2026-11-28 (the user), before the build: one 'i' per requirement ("One per requirement"); blue for `draft` and `needs the posting's text`; tinted green and red buttons ("Tinted green and red"); nothing in place of a locked View PDF ("Nothing"); labelled parts and plain words for where, with item names ("Label each part", "Plain words for where", "Item names"); one task, built now, before F59 ("One task, build it now"); the contact block, the sources and a group's category follow the same pattern ("Same pattern").
- The way the verification section works was explained to the user on 2026-11-28; the labels and plain wording above are what the user chose to make it clear.
- Not asked, filled in when writing this file: a path whose item no longer exists falls back to counting (see Technical notes), and a disabled Approve or Reject keeps its colour, dimmed.
