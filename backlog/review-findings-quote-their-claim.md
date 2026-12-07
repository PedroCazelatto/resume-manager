---
title: Review findings must quote what they flag
id: F67
version: next version
priority: P1
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07 with `qwen2.5:7b` (set in `OLLAMA_MODEL`; the default is `qwen3.5:27b-int4`). The model review (F17) returned 20 findings for one resume, and most of them were the model's own mistakes, not claims the resume made up:

- a problem about a different line: a skill was flagged for another skill of the same list, and two unrelated lines were flagged for a detail neither of them mentions;
- a problem that contradicts its own line: a language level was flagged as "the profile states <level>, not <another level>", while the line states that very level;
- a problem about something the line doesn't say: a certification line (name, issuer, date) was flagged for a course description it doesn't contain.

Each problem was also worded "The profile does not mention …", so the list reads like a list of what the profile lacks. The user's reading was that verification "checked what was missing on the profile, instead of checking for made-up things on the resume". The review is meant to find made-up claims (`src/use-cases/prompts/review-resume.ts`), but neither its findings nor their wording showed that.

One more cause: the summary cited only `summary.md`, which holds the candidate's goals and target roles. The review judges a claim against the files it cites, so the summary was judged against the goals alone, although the tailoring prompt has the summary written from the whole profile.

At least one finding was real: the summary claimed a quality the profile never states, probably taken from the posting.

This must be fixed before F68 (The model fixes verification problems, then verifies again). Once the model fixes findings automatically, a false alarm would delete a true line.

## Behaviour

- **Each finding quotes its claim.** For every unsupported claim, the model gives the claim's `id`, a `quote` (the exact words of that claim the profile doesn't support, copied from the claim's text), and a `problem`.
- **A finding whose quote isn't in its claim is dropped.** The code keeps a finding only when its quote appears in the text of the claim it names. Both are compared after Unicode NFKC normalisation, lower-casing, and collapsing runs of white space; an empty quote never matches. A dropped finding is the model's error, not a failure (Art. II.5 as amended in 17.0.0). It isn't saved as a failure, but `verification.md` records how many were dropped, as `review.dropped` (written only when more than zero).
- **The Verification card says so.** When findings were dropped it shows one line: "The model review dropped N findings whose quote wasn't in the line they named." ("1 finding" when N is 1.)
- **Problems are worded from the resume's side.** The review prompt asks for a `problem` of one short English sentence saying what the resume claims that the profile doesn't state, e.g. "Claims a team of 8; the cited files give no team size." It no longer asks for "what the files don't state".
- **The summary is judged against the whole profile,** like a skill: it reaches the review with no sources, so it is supported when any file states it. `summary_sources` stays in `resume.md` and keeps its deterministic check (it must cite existing files).
- **Each problem shows less.** In the Verification card, each failure shows "Problem:" and "In the resume:" only, with its Dismiss / Restore button. "Check:" and "Where:" are no longer shown. `check` and `where` stay in `verification.md`, because the fix step of F68 needs `where`.
- A kept review failure stores its quote as `quote` in `verification.md`, so F68's fix step knows which words to change. Deterministic failures have no quote.
- The deterministic checks (F15) don't change.

## Acceptance criteria

- [ ] `reviewReplySchema` requires `quote` for each finding (`src/use-cases/pipeline/review-resume.ts`).
- [ ] With the model mocked: a finding whose quote is in its claim becomes a failure with that `quote`; a finding whose quote isn't (a different line's word, or an empty quote) is dropped and counted in `review.dropped`; the comparison ignores case and runs of white space.
- [ ] `resumeClaims` (`src/domain/verification/claims.ts`) gives the summary no sources; a test covers it.
- [ ] A prompt test checks that the review prompt asks for the quote and for the problem worded from the resume's side.
- [ ] `verificationSchema` (`src/domain/verification/schema.ts`) accepts `review.dropped` (a whole number of at least 1) and a failure's `quote`; older files without them stay valid.
- [ ] The Verification card (`src/components/verification-view.tsx`) shows neither "Check:" nor "Where:", and shows the dropped line when `review.dropped` is set. `describeWhere` (`src/domain/verification/where.ts`) and its tests are removed if nothing else uses them.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the model is mocked in tests (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2). Decision 38's sentence about what each failed check reads ("`Problem:`, `In the resume:`, `Check:` … and `Where:` …") becomes "`Problem:` and `In the resume:`". This task's decisions move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Constitution 17.0.0 (Art. II.5 and the `verification.md` row of Art. IV.5) must be committed before this is built (Art. X.4). It is waiting for the user's review.
- The quote check is pure and belongs in `src/domain/verification/` (Art. V.3); the review step in `src/use-cases/pipeline/review-resume.ts` applies it. "Verify again" (`src/use-cases/pipeline/verify.ts`) and the pipeline (`src/use-cases/pipeline/run.ts`) both go through `reviewResume`, so both get it.
- `withFullVerification` (`src/domain/verification/update.ts`) sets the new `review`, including `dropped`. Dismissals are still carried over by `check`, `where` and `claim`.
- Art. V.6: structured output with a schema, low temperature, nothing tied to one model. The guard must work with any model.
- Art. II.7: claims stay delimited data in the prompt.
- Don't read `profiles/` (Art. III.5). Tests use `example-profiles/` and fixtures.

## Depends on

- Constitution 17.0.0 committed.

## Decisions

- Decided 2026-12-07 (the user): the review must quote the exact words it finds unsupported, and a finding whose quote isn't in that line is dropped as the model's own error. Dropped findings are counted in `verification.md`, so nothing is silently ignored.
- Decided 2026-12-07 (the user): "Check" and "Where" are no longer shown on each problem.
- Decided 2026-12-07 (the user): the profile is the source of truth and isn't edited to clear a failure. The constitution's Art. II.5 no longer says "changing the resume or the profile".
