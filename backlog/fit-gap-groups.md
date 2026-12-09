---
title: Fit/gap with must-haves and nice-to-haves in their own groups, without the keywords line
id: F72
version: next version
priority: P3
reported: 2026-12-09
---

## Problem

Tested on 2026-12-09: in the "Fit/gap analysis" card of a resume's page, must-haves and nice-to-haves sit in one table. Must-haves come first, but the only sign of a requirement's importance is a small grey "must-have" or "nice-to-have" under its text, so the two are hard to tell apart at a glance. The card also ends with a "Keywords:" line, which the user doesn't need.

## Behaviour

- Inside the card, the requirements are in two groups, each with a heading: "Must-have" first, then "Nice-to-have". Each group has its own table with the same columns as now (Requirement, Match, Why), the same rows, and the same narrow-width layout (each requirement a card with "Match:" and "Why:" labels below 512 px, decision 38).
- A group with no requirements is left out, heading included.
- The small grey "must-have" / "nice-to-have" text under each requirement goes; the heading says it.
- The card's description stays: "N of M must-haves matched · <model>".
- The "Keywords:" line at the end of the card goes. Only the UI changes: `analysis.md` keeps its `keywords`, and the tailoring prompt still gets them (pipeline step 4, Art. VI.4).
- Each requirement's 'i' with its sources stays (decision 38).

## Acceptance criteria

- [ ] The card shows a "Must-have" heading with its table, then a "Nice-to-have" heading with its table; a group without requirements isn't shown.
- [ ] No requirement shows its importance as text under it, and there is no "Keywords:" line.
- [ ] Each table keeps its keyboard-scrollable region (`tabIndex`, `role="region"`, an `aria-label` naming its group) and its narrow-width layout.
- [ ] Nothing changes in `analysis.md`, its schema, or the prompts.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md` (decision 38 describes the fit/gap table), links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- File: `src/components/analysis-view.tsx` (UI only, Art. V.3). The group headings sit inside the card, below its header, as `<h3>` (the card's title is an `<h2>`, `src/components/section-card.tsx`).
- Use the modern-web-guidance skill for the HTML/CSS details; fetch one guide per call so nothing is written outside the repo.
- Don't run the app; the user checks it (Art. IX.7).

## Depends on

Nothing.

## Decisions

- Decided 2026-12-09 (the user): two groups with headings, "Must-have" then "Nice-to-have", each with its own table; no keywords at the end of the section.
