---
title: Verification accepts the same meaning in other words, and the fix keeps true lines
id: F76
version: next version
priority: P1
reported: 2026-12-09
---

## Problem

Tested on 2026-12-08 with `qwen2.5:7b` (set in `OLLAMA_MODEL`; the default is `qwen3.5:27b-int4`). The user found verification too pedantic: it expects the profile's exact words when the resume says the same thing in other words. In the run looked at (read with the user's permission; the examples below are generic), every open failure came from the model review (F17), none from the names, dates and numbers checks (F15):

- a line saying something was "built from scratch" was flagged because the profile says "built from the ground up";
- "started implementing X" was flagged against a profile that says "starting to implement X";
- a skill was flagged because the profile states it inside a project rather than in the skills list, although a skill with no sources is supported when any file states it;
- a near-synonym for a field of study was flagged as a different field.

Since F68 (The model fixes verification problems, then verifies again), a false alarm is not only noise: the model's fix acts on it. In that run the fix removed true lines (including the two above) instead of rewording them. It also rewrote the summary starting with the candidate's goals copied from `summary.md` ("Goal: find a job in …"), because the fix prompt doesn't carry the tailoring prompt's rule that `summary.md` holds goals, not the summary's text.

## Behaviour

**The model review** (`src/use-cases/prompts/review-resume.ts`) states, in its rules:

- A claim is supported when its sources state the same meaning in other words: synonyms and near-synonyms (e.g. "built from scratch" and "built from the ground up"), a different tense or form (e.g. "started implementing X" and "starting to implement X"), and condensing or combining what several files say.
- A skill is supported when any file states it, in any context: the skills list, a job, a project, a course.
- A claim is unsupported only when it adds a fact, changes one, or makes one bigger than the files state (e.g. "led" for "took part in", "the complete migration" for "a migration"). When in doubt whether two wordings mean the same, the claim is supported.
- Everything else of F17 and F67 stays: the quote guard, the problem worded from the resume's side, numbers written as words.

**The fix** (`src/use-cases/prompts/fix-resume.ts`, F68):

- It states the summary rule of the tailoring prompt, in the same words: the summary is written from the whole profile, and `summary.md` holds only the candidate's goals and target roles, never the summary's text.
- It rewords before it removes: when the sources state the line's fact in other words, the line is reworded with the sources' own words; a line is removed only when its sources state nothing it could say instead.

Neither change is a new check: verification still runs as F68 says, and only the prompts change.

## Acceptance criteria

- [ ] A prompt test (`src/use-cases/prompts/review-resume.test.ts`) checks the review states the same-meaning rule with its examples, the skill-in-any-context rule, the adds/changes/makes-bigger rule and "when in doubt, supported".
- [ ] The summary rule is exported from one place and used by both the tailoring prompt and the fix prompt, as the voice rule is (`src/use-cases/prompts/voice.ts`); a prompt test checks both prompts state it.
- [ ] A prompt test (`src/use-cases/prompts/fix-resume.test.ts`) checks the fix states the reword-before-remove rule.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the model is mocked in tests (Art. IX).
- [ ] The user checks it on a real posting (the assistant doesn't run the app, Art. IX.7). If the review still flags the same meaning in other words with the default model, report it again as a new task.
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md` (decision 46 describes the fix), links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Layer: `src/use-cases/prompts/` only (Art. V.3, V.7). No domain, schema or UI change.
- Art. II.2 allows rewording and using an identical-meaning term; Art. II.5 keeps the review's job: claims the profile doesn't support. The rules must not let a real addition through: the examples of what stays unsupported come with the examples of what passes.
- Art. V.6: plain wording, no model-specific tricks; the review stays at low temperature.
- The task file's examples are generic. Don't read `profiles/` (Art. III.5); tests use `example-profiles/` and fixtures.

## Depends on

Nothing.

## Decisions

- Decided 2026-12-09 (the user): verification is too pedantic, "expecting exact words when two phrases have the same meaning". Fix it with clearer review rules only: no second model call, no profile quote on each finding.
- Decided 2026-12-09 (the user): the fix's problems seen in the same run (the summary copied from `summary.md`, true lines removed instead of reworded) are part of this task.
- Decided 2026-12-09 (the user): priority P1.
