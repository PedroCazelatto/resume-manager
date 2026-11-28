---
title: Reorganize the code into domain, use cases, ports and adapters
id: F57
version: next version
reported: 2026-11-28
---

## Problem

The user, on 2026-11-28: "We must also review the structure of the folders and files, as it must be something more clean code oriented, combining the positive sides of Domain Driven Design and Hexagonal Architecture."

Today the layers are blurred:

- `src/core/` mixes the domain model (schemas, rules) with orchestration (the pipeline) and with the interfaces of the outside world (`LlmClient` in `src/core/llm.ts`, `JobFetcher` in `src/core/posting/job-fetcher.ts`).
- The interfaces `ProfileStore` and `TemplateStore` are declared inside their own adapters (`src/adapters/profile-store.ts`, `src/adapters/template-store.ts`), so the code that uses them imports from `src/adapters/`.
- `src/app/` holds, next to the Next.js routes, the operations the UI starts (`run.ts`, `runs.ts`, `archive.ts`, `folders.ts`, `update.ts`, `home.ts`), which build their adapters themselves and answer HTTP `Response`s, and the wiring of the adapters (`profiles.ts`, `llm.ts`, `templates.ts`).

## Behaviour

Nothing the user sees changes. The code moves into this structure, chosen by the user ("Layers first"):

```
src/
├── domain/            pure model, per context
│   ├── profile/
│   ├── posting/
│   ├── job-application/
│   ├── resume/
│   ├── verification/
│   ├── template/
│   ├── run/
│   └── shared/markdown/
├── use-cases/         orchestration through ports
│   ├── pipeline/      analyse, tailor, review, verify
│   ├── prompts/       one file per step (Art. V.7)
│   └── runs/          start, retry, paste, cancel
├── ports/             ProfileRepository, TemplateRepository, LlmClient, JobFetcher
├── adapters/          fs/, ollama/, http/, config.ts
├── composition/       wires adapters into use cases
├── app/               Next.js routes (driving side, thin)
└── components/        React UI
```

### What each layer holds, and what it may import

| Layer | Holds | May import |
|---|---|---|
| `src/domain/<context>/` | Schemas, value objects and rules of one context: no I/O, no clock, no random IDs, no Next.js or React | `src/domain/` only (and pure libraries: zod, yaml, handlebars) |
| `src/use-cases/` | The pipeline steps, the prompts, the run queue's registry and the operations the UI starts (start, retry, paste, cancel, read the list of resumes, select a profile). They receive their ports as arguments, and answer plain results, never HTTP `Response`s | `src/domain/`, `src/ports/` |
| `src/ports/` | The interfaces of the outside world and the types of their contracts (requests, replies, errors), with the small pure helpers that are part of a contract (e.g. `parseLlmReply`, `LlmError`) | `src/domain/` |
| `src/adapters/` | The implementations of the ports: `fs/` (profiles, templates), `ollama/`, `http/` (the job fetcher), and `config.ts` (environment variables) | `src/domain/`, `src/ports/` |
| `src/composition/` | Builds each adapter from the configuration and hands the use cases their ports; the clock, random IDs and the one run registry of the process are made here. The only place that picks an implementation | everything above |
| `src/app/` | Next.js pages, route handlers and server actions: read the request (and the profile cookie), call a use case through `src/composition/`, shape the answer (HTTP status, JSON, redirect) | `src/composition/`, `src/use-cases/` (types), `src/domain/` (types and pure helpers), `src/components/` |
| `src/components/`, `src/lib/` | React UI and UI helpers | `src/domain/` (types and pure helpers), `src/lib/`, the server actions and answer types of `src/app/`, the API over HTTP; never `src/adapters/` or `src/composition/` |

A lint rule (`eslint.config.mjs`, `no-restricted-imports`) enforces the "May import" column for `src/domain/`, `src/use-cases/`, `src/ports/` and `src/adapters/`, and keeps the I/O modules (`fs`, `http`, `net`, `dns`, `child_process`, …) out of everything but `src/adapters/`, as the current rule does for `src/core/`.

### Where today's files go

| Today | Moves to |
|---|---|
| `src/core/profile/*` | `src/domain/profile/` |
| `src/core/posting/*` except `job-fetcher.ts` | `src/domain/posting/` |
| `src/core/posting/job-fetcher.ts` (`JobFetcher`, `FetchedPosting`) | `src/ports/job-fetcher.ts` |
| `src/core/application/*` | `src/domain/job-application/` |
| `src/core/resume/*` | `src/domain/resume/` |
| `src/core/verification/*` | `src/domain/verification/` |
| `src/core/template/*` | `src/domain/template/` |
| `src/core/runs/*` | `src/domain/run/` |
| `src/core/markdown/*` | `src/domain/shared/markdown/` |
| `src/core/home/table.ts` (reworked by [sidebar-resume-list](sidebar-resume-list.md)) | `src/domain/job-application/` (the list of resumes is derived from applications and runs) |
| `src/core/llm.ts`: `LlmClient`, `LlmRequest`, `LlmProgress`, `LlmError`, `LlmErrorKind`, `parseLlmReply` | `src/ports/llm-client.ts` |
| `src/core/llm.ts`: `stopIfCancelled`, `estimatePromptTokens`, `contextWarning`, `generateWithWarning` | `src/use-cases/pipeline/llm.ts` |
| `src/core/pipeline/*` | `src/use-cases/pipeline/` |
| `src/core/prompts/*` | `src/use-cases/prompts/` |
| `ProfileStore`, `ProfileList` (declared in `src/adapters/profile-store.ts`) | `src/ports/profile-repository.ts`, renamed `ProfileRepository` |
| `TemplateStore` (declared in `src/adapters/template-store.ts`) | `src/ports/template-repository.ts`, renamed `TemplateRepository` |
| `src/adapters/profile-store.ts`, `template-store.ts` | `src/adapters/fs/profile-repository.ts`, `template-repository.ts` |
| `src/adapters/ollama-client.ts` | `src/adapters/ollama/ollama-client.ts` |
| `src/adapters/job-fetcher.ts` | `src/adapters/http/job-fetcher.ts` |
| `src/adapters/config.ts` | stays |
| `src/app/runs.ts`, `run.ts`, `folders.ts`, `archive.ts`, `update.ts`, `home.ts` | `src/use-cases/runs/` (and `src/use-cases/` folders by subject where they aren't about runs), with their adapters passed in and plain results instead of `Response`s; the route handlers in `src/app/api/` shape the HTTP answers |
| `src/app/profiles.ts` (`profileStore`), `llm.ts`, `templates.ts` (`templateStore`, `DEFAULT_TEMPLATE`) | `src/composition/` |
| `src/app/profiles.ts` (the profile cookie: `readSelectedProfile`, `writeSelectedProfile`) | stays in `src/app/` (it reads the request; Next.js's `cookies()` is driving-side code) |
| `*.test.ts` | next to the file they test, wherever it goes |
| `src/components/`, `src/lib/` | stay |

The names in this table are the intent; a file that doesn't fit it (for example code shared by two layers, or a module that does I/O and logic together) is a question for the user, not a guess.

## Acceptance criteria

- [ ] `src/core/` no longer exists; every file is in the layer the table gives it, with its tests next to it.
- [ ] `src/use-cases/` imports no adapter and builds none: every port is passed in, and the clock and random IDs come from `src/composition/`.
- [ ] No use case answers an HTTP `Response`; the route handlers shape the answers. Every route answers the same status codes and bodies as before.
- [ ] `ProfileStore` and `TemplateStore` are `ProfileRepository` and `TemplateRepository`, declared in `src/ports/`.
- [ ] The lint rule enforces the import table; a test import that breaks it fails `npm run lint`.
- [ ] The prompts are in `src/use-cases/prompts/`, one per step (Art. V.7).
- [ ] No behaviour changes: the same tests pass (moved, with only their imports changed, plus tests for any code split out of a mixed file), and the app is checked in a browser against `npm run dev` with `PROFILES_DIR=./example-profiles OLLAMA_THINK=false` (Art. III.5): the home page, the list of resumes, a resume's page, the printable page, adding a link (with the fetcher answering from a local listener, no request leaving the machine).
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- [ ] Every backlog file's "Where it lives" and "Technical notes", `decisions.md`, `CLAUDE.md`'s "Where things live" and the README name the new paths. `CLAUDE.md` and the README are committed only after the user has reviewed them (Art. XI.5).
- [ ] This file says `version: implemented` in the implemented format, and `backlog/index.md` lists it under Implemented.

## Technical notes

- **Needs the constitution amended first** (Art. X.4): Art. V.3, V.4, V.7 and IX.2 name `src/core/` and `src/adapters/`. The amendment (version 13.0.0) is in `constitution.md`; this task waits until the user has approved and committed it.
- Move files with `git mv`, so the history follows them, one layer per commit where it keeps the checks green (e.g. domain, then ports, then use cases, then adapters and composition, then the lint rule), each commit passing typecheck, lint and tests.
- Imports use the `@/` alias (`tsconfig.json`), e.g. `@/domain/profile/schemas`.
- Tests that copy `example-profiles/` to a scratch folder keep doing so; the example applications they rely on are not in git (open questions 14 and 26), so they stay where they are.
- `next.config.ts`, `vitest.config.mts` and `tsconfig.json` change only if a path in them does.
- No new dependency (Art. IX.4), no speculative abstraction (Art. IX.5): `CvTextExtractor` and `PdfRenderer` get their ports only with the first feature that needs them (Art. V.3).

## Depends on

- The amendment of the constitution to 13.0.0, approved by the user and committed.
- Built after [implied-skill-other-name](implied-skill-other-name.md), [sidebar-resume-list](sidebar-resume-list.md) and [disable-archive-and-update](disable-archive-and-update.md) (the user, 2026-11-28: "Fix, UI, then restructure"), so the table's code is gone before the move.

## Rules it follows

- Art. V.3 as amended (the layers and their imports), V.4 (the domain and the use cases assume no local filesystem, Ollama or long-lived process), V.7 (prompts), IX.2 (tests cover the domain and the use cases), IX.3, IX.6 (small commits).

## Notes

- Decided 2026-11-28 (the user), choosing between bounded-context modules each with its own hexagon and hexagonal layers with contexts inside: "Layers first", with the tree shown above.
- Decided 2026-11-28 (the user): the order of the work is the implied-skill fix, then the sidebar and home page with the disabled features, then this task, then [view-profile](view-profile.md) in the new structure.
- The layer for the operations the UI starts is named `use-cases`, not `application`, so it isn't confused with a job application (`src/domain/job-application/`).
