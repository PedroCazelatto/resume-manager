---
title: Keep a run going when an implied skill is named differently in the skills list
id: F54
version: next version
reported: 2026-11-28
---

## Problem

The tailoring step fails with "The model flagged 1 implied skill(s) under a different name than the one it wrote in the skills list. Try again." The check exists so that a pending implied skill can't reach the PDF under another spelling (Art. II.3), but it throws the whole resume away for a naming slip, and the user has to start the run again. The user, on 2026-11-28: "I don't want to get an error just because the model used another skill name, it should be available."

## Behaviour

- **No error for a name mismatch.** The tailoring step no longer refuses a reply whose implied skill isn't written the same way in the skills list.
- **The model names each implied skill's group.** Each entry of `inferences` in the model's reply also carries `category`: the skills group (the `category` of an entry of `skills`) the skill belongs in. The tailoring prompt asks for it.
- **A missing implied skill is added, pending.** When no item of the reply's `skills` matches an implied skill's name (trimmed, case-insensitive, the comparison used today), the app adds the skill as an item at the end of the group whose `category` matches the inference's `category` (trimmed, case-insensitive). When no group matches, the app adds a new group with that `category` at the end of `skills`. The inference stays `pending`, so the skill stays out of the rendered resume and the PDF until the user approves it (Art. II.3), exactly like any other implied skill.
- **The other spelling is checked like any skill.** An item of `skills` that the model wrote under another name is not an implied skill for the app: it goes through the model review of every claim, like every skill that isn't an implied one ([model-claim-review](model-claim-review.md)). If the profile doesn't support it, the review fails it, and printing stays blocked until that failure is cleared or dismissed (Art. II.5, VI.7).
- **`category` is not saved.** `resume.md`'s `inferences` keep the fields of Art. IV.5 (skill, sources, status) plus what is saved today; the category only places the skill in the list.

## Acceptance criteria

- [ ] A reply whose implied skill isn't in `skills` no longer fails: the skill is added at the end of the group named by its `category`, or in a new group with that name at the end of `skills`, and the inference is `pending`.
- [ ] A reply whose implied skill is already in `skills` (any case, surrounding spaces ignored) is saved as today, with nothing added.
- [ ] The rendered resume leaves out the added skill while it is pending or rejected, and shows it once approved (`src/core/resume/render.ts`, unchanged rule).
- [ ] A skill written under another name stays in `skills` and is among the claims the model review checks (`resumeClaims`).
- [ ] `resume.md` holds no `category` in its `inferences`.
- [ ] The tailoring prompt asks for `category` on each implied skill, naming it as the group the skill goes in.
- [ ] Tests cover the cases above with the model mocked (Art. IX.2).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] This file says `version: implemented` in the implemented format, `backlog/index.md` lists it under Implemented, and [implied-skills-approval](implied-skills-approval.md) no longer says a mismatched name is rejected.

## Technical notes

- `src/core/pipeline/tailor-resume.ts`: `tailorReplySchema` (add `category: z.string().min(1)` to each inference), and `tailorResume` (replace the `unmatched` check that throws `LlmError("invalid-output", …)` with the placing described above; strip `category` before the inferences are saved). Keep the placing in a small pure function in the same file or in `src/core/resume/`, so it is unit-tested on its own.
- `src/core/prompts/tailor-resume.ts`: the rule that reads "Write it in "inferences" exactly as it is written in "skills"" also asks for the group in `category` (Art. V.7).
- `src/core/resume/render.ts` (hides pending and rejected inferences by name) and `src/core/verification/claims.ts` (leaves implied skills out of the review, reviews every other skill) already do the rest; they need no change.
- `src/core/pipeline/tailor-resume.test.ts`: the test that expects "under a different name" becomes the tests of the new behaviour.
- The step is core code, with no I/O (Art. V.3).

## Depends on

- [tailored-resume](tailored-resume.md), [implied-skills-approval](implied-skills-approval.md), [model-claim-review](model-claim-review.md) (all implemented).

## Rules it follows

- Art. II.3 (an implied skill is flagged, pending until the user approves it, and never in a PDF while pending), II.5 and VI.7 (any other skill is reviewed against the profile, and an unsupported one blocks printing), V.6 (structured output validated against a schema), V.7 (the prompt stays in its file).

## Notes

- Decided 2026-11-28 (the user), choosing among: adding the skill and keeping it pending, keeping it only in the implied-skills list, and looser name matching: "Add it, keep it pending". The option as put to the user: "No error. The model also names the skills group of each implied skill; if the list lacks it, the app adds it there as pending. The other spelling stays in the list and goes through the model review like any skill, so it still can't reach the PDF unchecked."
