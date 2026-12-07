---
title: Write the resume in the first person, and say each availability once
id: F65
version: next version
priority: P1
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07, two problems with how the model writes a resume:

1. **Third person.** The summary was written in the third person. It named the candidate and went on with "his" ("<Name> is a versatile candidate… His experience… make him a suitable fit…"). A resume speaks for its owner, so this reads wrong on every resume. The tailoring prompt (`src/use-cases/prompts/tailor-resume.ts`) never says which voice to use. The Ireland template's rule, "three short sentences about the person's experience", leaves the model to pick one, and it picked the third person.
2. **Availability repeated, with its reason.** The Availability section said the same unavailability twice. The first line was the availability entry's title; a bullet below it said the same unavailability again, followed by its reason (what the candidate does at that time). The reason doesn't belong on a resume. The profile's availability file (`extras/<slug>.md` with `type: availability`) has a title that states the availability and bullets that restate it, with reasons and other notes. The template prints the title and then every bullet the model copied. Its rule, "only what the profile's availability entries say", stops the model from adding facts but not from copying every line, repetitions and reasons included.

## Behaviour

- **Voice.** Everything the model writes in a resume (the summary, every bullet, every extra) is in the implied first person, as resumes are written: no subject pronoun, and never the candidate's name, "he", "she", "him", "his", "her" or "I". For example: "Versatile engineer with…", "Led the migration…".
- **Availability.** In an availability entry, the model states each fact once, as short phrases, with no reasons or explanations: never why the person is unavailable, nor what they do at that time. The title says when the person can work; a bullet only adds a fact the title doesn't say, such as when they can start. Generic example: the title "Available any time except weekday mornings", and one bullet, "Can start immediately".
- Both rules are in the tailoring prompt, so they cover every country's template. The Ireland template is not changed.
- "Regenerate" (F64) uses the same prompt, so it follows both rules too.
- Neither rule is a verification check. The model review judges only whether the profile supports each claim (Art. II.5), and a repeated or explained line is still true.
- Nothing is added to the profile or taken from outside it (Art. II.1): the availability rule only limits what is copied.

## Acceptance criteria

- [ ] `tailorResumeSystem` states both rules under "Writing", with the examples above, whatever the template and the rejected skills.
- [ ] A prompt test checks both (`src/use-cases/prompts/tailor-resume.test.ts`, new).
- [ ] The voice rule's text is exported from one place, so the fix step of F68 (The model fixes verification problems, then verifies again) can use the same words.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the model is mocked in tests (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Layer: `src/use-cases/prompts/` only (Art. V.3, V.7). No domain, template or UI change.
- Art. VII.2: the template's rules still apply. Both rules are added to the prompt's own "Writing" rules, beside "Write everything in English". They don't contradict the Ireland template, whose Availability rule ("only what the profile's availability entries say; leave the section out if there are none") stays as it is.
- Art. V.6: don't rely on one model's quirks. The rules are plain wording, with no model-specific tricks.
- The run of 2026-12-07 used `qwen2.5:7b` (set in `OLLAMA_MODEL`), not the default `qwen3.5:27b-int4`. A smaller model follows rules less reliably, but the prompt must state them for any model. If the availability keeps repeating with the default model, report it again as a new task.
- Don't read `profiles/` (Art. III.5).

## Depends on

Nothing.

## Decisions

- Decided 2026-12-07 (the user): implied first person, with no pronouns ("Versatile engineer with…"), never the name, "he", "she" or "I". The rule goes in the tailoring prompt, so it covers every country's template.
- Decided 2026-12-07 (the user): the model repeated the unavailability and explained its reason on the second line; "it is not necessary to explain".
- Decided 2026-12-07 (the user): F69 (Say each availability once, without reasons) is merged into this task, as a rule in the tailoring prompt rather than a change to the Ireland template.
