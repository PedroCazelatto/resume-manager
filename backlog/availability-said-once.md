---
title: Say each availability once, without reasons
id: F69
version: next version
priority: P2
reported: 2026-12-07
---

## Problem

Tested on 2026-12-07: the resume's Availability section said the same unavailability twice. The first line was the availability entry's title. A bullet below it said the same unavailability again, followed by its reason (what the candidate does at that time). The reason doesn't belong on a resume.

Cause: the profile's availability file (`extras/<slug>.md` with `type: availability`) has a title that states the availability and a body of bullets that restate it, with reasons and other notes. The Ireland template prints each availability entry's title and then every bullet the model copied (`{{#each extras.availability}}<li>{{title}}</li>{{#each bullets}}<li>{{this}}</li>{{/each}}{{/each}}`). Its rule, "Availability: only what the profile's availability entries say; leave the section out if there are none", stops the model from adding facts but not from copying every line, repetitions and reasons included.

## Behaviour

- The Availability section states each availability fact once, as short phrases, with no reasons or explanations: never why the person is unavailable, nor what they do at that time. Generic example: the title "Available any time except weekday mornings", and one bullet only for a fact the title doesn't say, such as "Can start immediately".
- The fix is in the Ireland template's rules (`templates/ireland.html`, the `<script type="text/markdown" id="rules">` block). The Availability line becomes:
  "Availability: only what the profile's availability entries say, each fact once. The title says when the person can work; a bullet only adds a fact the title doesn't say (e.g. when they can start). No reasons or explanations, such as why they are unavailable. Leave the section out if there are none."
- The layout is not changed: it still prints the title and the bullets.
- Nothing is added to the profile or taken from outside it (Art. II.1): this only limits what is copied.

## Acceptance criteria

- [ ] The Ireland template's rules have the new Availability line above, and nothing else in the template changes.
- [ ] The template still parses (`src/domain/template/template.test.ts`), and the rules still reach the tailoring prompt (existing tests).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass (Art. IX).
- [ ] The user reviewed the template change before it was committed (Art. VII.5).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- Art. VII.5: only the user changes templates; an AI assistant may edit one when the user explicitly asks, and the user reviews the change before it is committed. The user asked for this change on 2026-12-07.
- Art. VII.2: the template's rules are loaded into the tailoring prompt as they are; no code change is needed.
- The run of 2026-12-07 used `qwen2.5:7b`, not the default `qwen3.5:27b-int4`. A model may still break a rule. F68 (The model fixes verification problems, then verifies again) doesn't catch this, because a repeated line is still true. If it keeps happening with the default model, report it again as a new task.
- Don't read `profiles/` (Art. III.5).

## Depends on

Nothing.

## Decisions

- Decided 2026-12-07 (the user): the model repeated the unavailability and explained its reason on the second line; "it is not necessary to explain".
- Decided 2026-12-07: fixed in the template's rules, not in the layout, so an entry's bullets can still add a fact the title doesn't say.
