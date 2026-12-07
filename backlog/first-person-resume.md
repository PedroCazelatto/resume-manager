---
title: Write the resume in the first person, without the candidate's name
id: F65
version: next version
priority: P1
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07: the tailored resume's summary was written in the third person. It named the candidate and went on with "his" ("<Name> is a versatile candidate… His experience… make him a suitable fit…"). A resume speaks for its owner, so this reads wrong on every resume.

The tailoring prompt (`src/use-cases/prompts/tailor-resume.ts`) never says which voice to write in. The Ireland template's rule, "three short sentences about the person's experience", leaves the model to pick one, and it picked the third person.

## Behaviour

- Everything the model writes in a resume (the summary, every bullet, every extra) is in the implied first person, as resumes are written: no subject pronoun, and never the candidate's name, "he", "she", "him", "his", "her" or "I". For example: "Versatile engineer with…", "Led the migration…".
- The rule is in the tailoring prompt, so it covers every country's template, not only Ireland's. The template is not changed.
- "Regenerate" (F64) uses the same prompt, so it follows the rule too.
- The model review doesn't judge the voice: it judges only whether the profile supports each claim (Art. II.5). No new check is added for the voice.

## Acceptance criteria

- [ ] `tailorResumeSystem` states the rule under "Writing", with the two examples above, whatever the template and the rejected skills.
- [ ] A prompt test checks it (`src/use-cases/prompts/tailor-resume.test.ts`, new).
- [ ] The rule's text is exported from one place, so the fix step of F68 (The model fixes verification problems, then verifies again) can use the same words.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the model is mocked in tests (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Layer: `src/use-cases/prompts/` only (Art. V.3, V.7). No domain or UI change.
- Art. VII.2: the template's rules still apply. The voice rule is added to the prompt's own "Writing" rules, beside "Write everything in English".
- Art. V.6: don't rely on one model's quirks. The rule is plain wording, with no model-specific tricks.
- The run of 2026-12-07 used `qwen2.5:7b` (set in `OLLAMA_MODEL`), not the default `qwen3.5:27b-int4`. A smaller model follows rules less reliably, but the prompt must state the rule for any model.

## Depends on

Nothing.

## Decisions

- Decided 2026-12-07 (the user): implied first person, with no pronouns ("Versatile engineer with…"), never the name, "he", "she" or "I". The rule goes in the tailoring prompt, so it covers every country's template.
