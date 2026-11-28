---
title: Keep a run going when an implied skill is named differently in the skills list
id: F54
version: implemented
reported: 2026-11-28
---

## What it does

- The tailoring step no longer fails when an implied skill isn't written the same way in the skills list.
- The model names each implied skill's skills group in `category`. When no item of `skills` matches the implied skill (trimmed, case-insensitive), the app adds the skill at the end of the group whose `category` matches (trimmed, case-insensitive), or in a new group with that `category` at the end of `skills`. The inference stays `pending`, so the skill stays out of the rendered resume and the PDF until the user approves it.
- A skill the model wrote under another name stays in `skills` and goes through the model review of every claim, like any skill that isn't implied ([model-claim-review](model-claim-review.md)). If the profile doesn't support it, the review fails it and printing stays blocked until that failure is cleared or dismissed.
- `category` is not saved: `resume.md`'s `inferences` keep `skill`, `sources`, `reason` and `status`.

## Where it lives

- `src/use-cases/pipeline/tailor-resume.ts`: `tailorReplySchema` (each inference's `category`), `placeImpliedSkills` (the placing, pure), and `tailorResume` (places the skills and drops `category` before the inferences are saved).
- `src/use-cases/prompts/tailor-resume.ts`: the implied-skills rule also asks for the group in `category`.
- Unchanged: `src/domain/resume/render.ts` hides pending and rejected inferences by name, and `src/domain/verification/claims.ts` (`resumeClaims`) reviews every skill that isn't implied.

## Tests

- `src/use-cases/pipeline/tailor-resume.test.ts`: the prompt and the reply schema ask for `category`; a skill written under another name is kept and the implied one added in a new group, pending; a missing skill added at the end of the matching group; nothing added when the list already holds the skill in any case; no `category` in the saved inferences; the added skill rendered only once approved; the other spelling among the review's claims and the implied skill not; `placeImpliedSkills` on its own (matching group, new group, already listed in another group, two skills sharing a new group, the given list unchanged).
- `src/use-cases/pipeline/run.test.ts`: its tailoring reply carries `category`.

## Rules it follows

- Art. II.3 (an implied skill is flagged, pending until the user approves it, and never in a PDF while pending), II.5 and VI.7 (any other skill is reviewed against the profile, and an unsupported one blocks printing), V.6 (structured output validated against a schema), V.7 (the prompt stays in its file).

## Notes

- Reported 2026-11-28: the step failed with "The model flagged 1 implied skill(s) under a different name than the one it wrote in the skills list. Try again." The user: "I don't want to get an error just because the model used another skill name, it should be available."
- Decided 2026-11-28 (the user), choosing among: adding the skill and keeping it pending, keeping it only in the implied-skills list, and looser name matching: "Add it, keep it pending". The option as put to the user: "No error. The model also names the skills group of each implied skill; if the list lacks it, the app adds it there as pending. The other spelling stays in the list and goes through the model review like any skill, so it still can't reach the PDF unchecked."
- As built, and confirmed by the user on 2026-11-28 ("Keep all three"): implied skills are placed one after another in the reply's order, so two that name the same missing group share one new group, and an implied skill listed twice is added once; when several groups share the category, the skill goes in the first; the skill and the new group's name are added as the model wrote them, without trimming.
