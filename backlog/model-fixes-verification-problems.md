---
title: The model fixes verification problems, then verifies again
id: F68
version: next version
priority: P2
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07: verification (F15, F17) lists its failures and tells the user to "Fix the resume or your profile, or dismiss a false alarm". But the profile is the source of truth, not something to change to make a check pass. And rewriting resume lines one by one is work the model should do: the model wrote the line, and the profile says what it may say instead. As the user put it, verification's output should be used by a model, not by the user. The user may see what it found, but fixing it is the model's job.

## Behaviour

**The loop.**

- A run that verifies a resume fixes it once when verification finds open failures: generate → verify → fix → verify again → show what is still open. When the first verification finds nothing open, there is no fix and no second verification.
- This applies to every run that writes a resume (a new resume, "Try again", "Regenerate") and to "Verify again".
- "Verify" here means both checks: names, dates and numbers (F15), then the model review (F17, with the quote guard of F67).

**The fix.**

- One model call gets the open failures (a dismissed failure is a false alarm and is never fixed). For each failure it gets its `where`, its current value in the resume, its `problem`, its `quote` when it has one (F67), and the profile files its item cites. It also gets the whole profile, as the tailoring step does, without the rejected-skills list (decision 40).
- For each failure the model either rewords the line to what its cited files state or removes it. It never adds a fact (Art. II.1), follows the voice rule of F65 (implied first person), and writes in English (Art. VIII.1). What it may change depends on the failure:
  - a line of text (the summary, a bullet, a skill, an extra's title): reworded, or removed. The summary can only be reworded, because the resume must have one;
  - an item's header or one of its fields (`experience[0]`, `experience[0].company`, `education[1].start`, `certifications[0]`, …): the item's fields corrected to what its cited files state, or the whole item removed;
  - a `sources` list (`…sources`, `summary_sources`): corrected to profile files that exist and state the item;
  - a contact field (`contact.phone`, `contact.work_authorisation`): corrected to what `personal.md` states, or removed.
- Only the paths named by open failures change. Anything else in the model's reply is ignored, so lines that passed verification are never touched.
- A removed skill that is an implied skill (Art. II.3) is removed from `inferences` too.
- The posting is not sent to the fix step: fixing is about truth, not fit.

**What is recorded and shown.**

- Every change is recorded in `verification.md` under `fixes`, with `where`, the failure's `problem`, `before` (the claim's text before the fix), `after` (the claim's text after it, absent when the line was removed), `fixed_at` and `model` (Art. II.5, IV.5 as amended in 17.0.0). Fixes accumulate while the resume is current. "Regenerate" archives `verification.md` with them (F64).
- After the fix, `resume.md` is saved (atomically, keeping unknown fields, Art. IV.7–8), `verification.md` gets the fixes and its review stops being current, then both checks run again.

**The Verification card.**

- Its description no longer says "Fix the resume or your profile". With nothing open it reads, as now, "Every claim was checked against your profile and nothing failed." With failures open it reads "N of M problems still open. “Fix and verify again” asks the model to fix them; dismiss one that is a false alarm."
- Below its description, the card has the button that starts a run of the resume:
  - "Fix and verify again" while failures are open: fix, then verify;
  - "Verify again" while nothing is open but the model review isn't current (after an edit is saved): verify, and fix once if that finds failures, then verify again;
  - no button when the review is current and nothing is open.
  While its run waits or works, the button reads "Verifying… this can take minutes" and is disabled, as "Verify again" is today. It is also disabled while the editor has unsaved changes, with the hint "Save or discard your changes first.", so a fix can't overwrite an edit in progress. The editor's own "Verify again" button is removed.
- Each open failure keeps "Problem:", "In the resume:" and its Dismiss / Restore button (F67).
- Under the problems, a collapsed section "Fixed by the model (N)" lists every fix, newest first: "Problem:", "Was:" (before), and "Now:" (after) or "Removed".

**The run.**

- The fix and the second verification are steps of their own, listed only when they run, each timed (decision 39): "Fixing what verification found", "Checking names, dates and numbers again", "Reviewing every claim against its sources again".
- The run's badge in the top area and the card reads the button's name: "Fix and verify again" or "Verify again" (decision 19). Notifications are unchanged (decision 27).
- Cancelling during the fix leaves `resume.md` as it was. Cancelling during the second verification leaves the fixed `resume.md` with its fixes recorded and the review not current, so the card offers "Verify again". A run that failed or was cancelled after `verification.md` was first written isn't continued by "Try again" (that file exists, so the pipeline has nothing left); the card's button does it.
- The status rule doesn't change: `ready` once the review is current and every failure is fixed or dismissed (Art. II.5).

## Acceptance criteria

- [ ] With the model mocked: a run whose first verification finds open failures calls the fix once, saves the fixed `resume.md`, records each change in `fixes`, and verifies again; a run whose first verification finds nothing makes no fix call.
- [ ] The second verification never triggers another fix in the same run.
- [ ] A fix reply that changes a path with no open failure has that change ignored (test).
- [ ] A dismissed failure is not sent to the fix step (test).
- [ ] Removing a line or an item works at every kind of path listed above, including several removals in one list (apply removals from the highest index down), and a removed implied skill leaves `inferences` (tests in the domain).
- [ ] `verification.md` validates with `fixes` (fields as above); older files without it stay valid.
- [ ] A prompt test checks that the fix prompt states the truthfulness rules (only what the cited files state, never add a fact), the voice rule shared with F65, English, and that failures are delimited data (Art. II.7).
- [ ] The Verification card shows the wording, button and "Fixed by the model" section above; the editor has no "Verify again".
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the model is mocked in tests (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md` (decision 19 gets the new badge, decision 38 the card's button and fixes), links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Constitution 17.0.0 (Art. II.5, IV.5, VI.5) must be committed before this is built (Art. X.4). It is waiting for the user's review.
- New prompt `src/use-cases/prompts/fix-resume.ts` (Art. V.7) and step `src/use-cases/pipeline/fix-resume.ts`. The pipeline (`src/use-cases/pipeline/run.ts`) and "Verify again" (`src/use-cases/pipeline/verify.ts`, run kind `verify`) both call it. Applying the edits by path, and turning them into `fixes` entries, is pure and goes in the domain (e.g. `src/domain/resume/fix.ts`, `src/domain/verification/update.ts`) (Art. V.3).
- Suggested reply shape: a list of edits, one per open failure. Each edit names the failure's `where` (an enum of the open failures' paths) and carries either `remove: true` or a value with the schema of the resume field at that path (a string for a line, the item's schema for an item, a list of paths for `sources`). Validate it as any structured output (Art. V.6), at low temperature (0.1).
- `before`/`after` are the claim texts `resumeClaims` (`src/domain/verification/claims.ts`) gives for that path, before and after the edit; a deterministic failure on a field (e.g. `experience[0].start`) uses the field's value.
- New `RunStep` values for the three steps (`src/domain/run/events.ts`), with their labels in `src/components/use-run.tsx`. `runSteps` already lists only the steps a run started.
- The context-size warning (F40) applies to the fix call.
- The fix's voice rule is the text F65 exports.
- Don't run the app; the user checks it (Art. IX.7).

## Depends on

- Constitution 17.0.0 committed.
- F65 (Write the resume in the first person, without the candidate's name): the shared voice rule.
- F67 (Review findings must quote what they flag): without its guard, false alarms would delete true lines.

## Decisions

- Decided 2026-12-07 (the user): fixing is the model's job, not the user's, and the profile is not edited to clear a failure. The loop runs once, generate → verify → fix → verify again, then shows what is still open with a "Fix and verify again" button. What the model found may be shown to the user.
- Decided 2026-12-07 (the user): "Check" and "Where" are not shown on each problem (built in F67).
- Decided 2026-12-07: what the model fixed is recorded and shown (Art. II.5: nothing is fixed silently), in a collapsed "Fixed by the model" section. "Dismiss as a false alarm" stays. One button, named for what it will do: "Fix and verify again" with failures open, "Verify again" without.
