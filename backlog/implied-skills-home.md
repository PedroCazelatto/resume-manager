---
title: Decide implied skills on the home page, once per skill
id: F63
version: next version
reported: 2026-12-05
---

## Problem

The user, on 2026-12-05: "Move the implied skills to the home page, hiding the card if none is available. After approving one, we must edit the profile in the background. After rejecting one, ignore them. This way, the model won't suggest the same skill more than once. Also we need a list of rejected skills, so the model won't suggest an already rejected skill." And: "PDFs should not be locked while an implied skill is pending."

Today each resume's page lists its own implied skills; the same skill can be pending in several resumes; approving one adds it to that resume only, and writing it to `skills.md` is a separate step with a heading picker; a pending skill keeps the resume a draft and locks its PDF.

## Behaviour

- **The home page has an "Implied skills" card** listing every pending implied skill of the profile's resumes, one row per skill (the same name in any case counts once). Each row shows the skill, the reason and source files from its newest resume (the source files open the same dialog as on the resume page, decision 31), and the titles of the resumes it is pending in, each linking to its resume. With no pending skill, the card isn't shown.
- **Approve** decides the skill in every resume where it is pending: it becomes `approved` there, so it appears in those resumes. It is also written to `skills.md` in the background: a short model run picks the `##` heading it goes under, one of the file's headings or a new one it names, and the skill is added there as one bullet (a new section when the heading is new). Nothing is written when `skills.md` already lists it (decision 33's matching). While the run waits or works, the row reads "Adding to your profile…"; once written, the row goes. If the run fails, the row says why, with "Try again".
- **Reject** decides the skill in every resume where it is pending: it becomes `rejected` there, so it stays out of them. It is added to `skills.md`'s `rejected` field (Art. IV.5), and the row goes.
- **The model never proposes a rejected skill again.** The tailoring prompt is given the rejected list and told never to propose those skills; any it proposes anyway is dropped, from the implied skills and from the resume's skills list. An approved skill is in `skills.md` from then on, so it is a stated skill, not an implied one.
- **A resume's page no longer lists implied skills**, and says nothing about them.
- **A pending skill no longer holds a resume back.** It is left out of the PDF (Art. II.3), as today, but the resume can be printed, and its status ignores it: a resume is `ready` once its checks pass (Art. II.5).
- **Earlier decisions are left as they are.** Skills approved before this task and never added to `skills.md`, and skills rejected before it, aren't written anywhere.
- The skill run is in the run queue, one run at a time (decision 2), but it isn't a resume: it has no card in the sidebar's list and no notification.
- The profile page (F58) shows `rejected` like any field of `skills.md`; it is edited by hand to take a skill off the list.

## Acceptance criteria

- [ ] The home page lists the profile's pending implied skills once each, with reason, sources and resumes, and hides the card when there are none.
- [ ] Approve sets the skill `approved` in every resume where it was pending and writes it under the heading the model picks, in the background; the row shows "Adding to your profile…", then goes; a failed run shows why, with "Try again".
- [ ] A skill `skills.md` already lists isn't written again.
- [ ] Reject sets the skill `rejected` in every resume where it was pending and adds it to `skills.md`'s `rejected`, keeping every other field and the body (Art. IV.7), atomically (Art. IV.8).
- [ ] The tailoring prompt names the rejected skills; a rejected skill the model proposes anyway is dropped.
- [ ] The resume page has no implied-skills card, and no heading picker remains.
- [ ] A pending skill neither locks the PDF nor keeps the resume a draft.
- [ ] Tests cover, with `example-profiles/` or fictional data only (Art. III.5) and the model mocked: the card's rows (one per skill, newest resume's reason, the resumes), approve across resumes with the heading the mocked model picks (existing and new heading, already listed), reject across resumes and the `rejected` field, the prompt's rejected list and the dropped skill, a failed skill run, and the print and status rules without the pending skill.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass. The user checks the running app (Art. IX.7).
- [ ] This task is marked done as the backlog's rules say (Art. X.2).

## Technical notes

- Needs constitution 16.0.0 (Art. II.3, IV.5, IV.9, VI.6, VI.7) committed first (Art. X.4).
- `skills.md`'s schema (`src/domain/profile/schemas.ts`) gains `rejected` (a list of text, optional).
- Domain (pure): grouping the pending skills of the resumes into rows; the new status and print rules (`resumeStatus` in `src/domain/verification/schema.ts`, `printBlockers` in `src/domain/resume/print.ts`); adding a name to `rejected`; dropping rejected skills from a tailored resume (next to `placeImpliedSkills`, `src/use-cases/pipeline/tailor-resume.ts`). Adding a bullet under a heading is `addSkill` (`src/domain/profile/add-skill.ts`).
- Use cases: reading the rows, approving and rejecting, in `src/use-cases/profile/`; the skill run's step and its prompt (`src/use-cases/prompts/`, Art. V.7) pick the heading from the skill and `skills.md`'s headings, with the model's reply checked against a schema. The run registry gets a run kind for it (`src/use-cases/runs/`), kept out of the list of resumes.
- UI: the card on `src/app/page.tsx`, its parts in `src/components/` (the rows of `InferenceList` in `src/components/resume-view.tsx` move there); the resume page (`src/app/applications/[id]/page.tsx`) drops `InferenceList`; the approve-and-pick dialog (`AddToProfile`) and the review use case's `decideInference` and `addSkillToProfile` go.
- Profile files are written only through `ProfileRepository.replaceProfileFile` (atomic). Nothing of the profile or the resumes reaches the logs (Art. III.4).

## Depends on

- F16 implied skills approval, F07 write back implied skills, F54 implied skill other name, F58 view profile. All implemented.

## Rules it follows

- Art. II.3, II.5, III.4, III.5, III.7, IV.5, IV.7, IV.8, IV.9, V.3, V.7, VI.7, IX.2, IX.7; decisions 2, 31, 33.

## Notes

- Decided 2026-12-05 (the user): the rejected list is a field of `skills.md` ("A field in skills.md"); one row per skill ("One row per skill"); the model picks the heading ("Use the model to define the heading"), when the skill is approved ("When you approve"); the resume page says nothing ("Nothing. PDFs should not be locked while an implied skill is pending."); a pending skill doesn't keep the resume a draft ("No"); earlier decisions are left ("Leave them").
- Decided 2026-12-05 (the user), on resumes that could use an approved skill: "It is every resume that thought about this skill while being generated. It will be easier to store this info after we implement the database, so lets not implement this for now. Instead, lets just add a 'regenerate' button on resumes that are already done." That button is F64 regenerate resume.
- Not asked, as following from the answers: the row shows its newest resume's reason and sources; a failed skill run shows why with "Try again", and is lost on a restart like any run (decision 15); the skill run has no card or notification.
