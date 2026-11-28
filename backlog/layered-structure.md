---
title: Reorganize the code into domain, use cases, ports and adapters
id: F57
version: implemented
reported: 2026-11-28
---

## What it does

Nothing the user sees changes. The code is in the layers of constitution 13.0.0 (Art. V.3), chosen by the user ("Layers first"):

```
src/
├── domain/            pure model, per context: profile, posting, job-application, resume,
│                      verification, template, run, shared/markdown
├── use-cases/         pipeline/ (steps and llm.ts), prompts/, runs/ (registry, folders,
│                      execute, operations), job-application/ (archive, update,
│                      resume-list, resume-review), outcome.ts
├── ports/             profile-repository, template-repository, llm-client, job-fetcher
├── adapters/          fs/ (profile and template repositories), ollama/, http/, config.ts
├── composition/       profiles, templates, llm, runs (registry and use cases), resume
├── app/               Next.js pages, route handlers, server actions, http.ts
└── components/, lib/  React UI
```

- **The domain** holds the model with no I/O, clock or random IDs. The run's steps and events (`RunStep`, `RunEvent`, `ModelProgress`) moved from the pipeline into `src/domain/run/events.ts`, `FetchedPosting` from the fetcher's interface into `src/domain/posting/fetched-posting.ts`, and `ShownUpdate`/`shownUpdate` into `src/domain/job-application/update.ts`, so nothing in the domain imports another layer.
- **The ports** are the interfaces and the types of their contracts. `ProfileStore` and `TemplateStore`, declared inside their adapters before, are `ProfileRepository` and `TemplateRepository` in `src/ports/`. `LlmProgress` is the domain's `ModelProgress`. `LlmError` and `parseLlmReply` stay with the `LlmClient` port; the pipeline's helpers (`stopIfCancelled`, `estimatePromptTokens`, `contextWarning`, `generateWithWarning`) moved to `src/use-cases/pipeline/llm.ts`.
- **The use cases** get their ports, clock and random IDs passed in by factories (`createRunOperations`, `createExecuteRun`, `createArchiveOperations`, `createUpdateOperations`, `createReadHome`, `createResumeReview`, `createApplicationFolders`, `createRunRegistry`) and answer plain results: an `Outcome` (`src/use-cases/outcome.ts`), its value or a problem (`invalid`, `unknown`, `conflict`) with its message, never an HTTP response.
- **The composition** builds the adapters from the configuration and the use cases with them, the clock (`new Date`) and random IDs (`randomUUID`), and keeps the one run registry of the process on `globalThis`.
- **The app** stays thin: `src/app/http.ts` reads the selected profile from its cookie and turns an `Outcome` into the same HTTP answers as before (400, 404, 409, or 202/204 with the value); `src/app/run.ts` and `src/app/archive.ts` are the routes' side of the run and archive use cases; the resume page's server actions read the cookie, call the review use case and refresh the page. The sidebar's profile part, which reads the profiles, moved into `src/app/sidebar-profile.tsx`, and `SidebarContent` takes it as a prop.
- **A lint rule** (`eslint.config.mjs`, one `layer(...)` block per layer) keeps every import pointing inward: `src/domain`, `src/ports` and `src/use-cases` do no I/O and import neither Next.js, React, nor an outer layer; `src/adapters` imports only the domain and ports; only `src/app` and `src/composition` import `src/composition`; `src/components` and `src/lib` import neither adapters, composition nor use cases (the answer types they need are re-exported by `src/app/home.ts`). The app's integration tests may build adapters on scratch copies of the example profiles. Every block keeps the icon rule (F48).

## Where it lives

- Moves, with `git mv`: `src/core/*` into `src/domain/`, `src/use-cases/` and `src/ports/` as the task's table said; the adapters into `src/adapters/fs/`, `ollama/` and `http/`; `src/app/runs.ts` → `src/use-cases/runs/registry.ts`, `src/app/folders.ts` → `src/use-cases/runs/folders.ts`, `src/app/llm.ts` and `templates.ts` → `src/composition/`.
- New: `src/domain/run/events.ts`, `src/domain/posting/fetched-posting.ts`, `src/ports/profile-repository.ts`, `src/ports/template-repository.ts`, `src/use-cases/outcome.ts`, `src/use-cases/pipeline/llm.ts`, `src/use-cases/runs/execute.ts`, `src/use-cases/runs/operations.ts`, `src/use-cases/job-application/{archive,update,resume-list,resume-review}.ts`, `src/composition/{profiles,runs,resume}.ts`, `src/app/http.ts`, `src/app/sidebar-profile.tsx`.
- Gone: `src/app/update.ts` (its server action calls the use case directly).
- Commits: `8d12247` (core into domain, use cases and ports), `81a9cca` (adapters, ports of the repositories, composition), `0c6d1e0` (use cases with outcomes), `883de9b` (the lint rule), `242e004` (the paste order put back).

## Tests

- Every test moved with its file, with only its imports changed, and passes (751 in 53 files, with the paste-order test added by the fix); `src/use-cases/pipeline/llm.test.ts` holds the helpers' tests split out of `src/ports/llm-client.test.ts`.
- The use cases of runs, archiving, the update and the list of resumes are tested through `src/app` (`run.test.ts`, `archive.test.ts`, `update.test.ts`, `home.test.ts`) and the composition, on scratch copies of `example-profiles/`, with the profiles' wiring, the model and the fetcher mocked; the HTTP answers they check are unchanged.
- The lint rule was checked with throwaway files: `node:fs/promises` and `@/composition/profiles` in `src/domain`, an adapter in `src/use-cases`, and `@/composition/runs` in `src/components` each fail `npm run lint`.
- Checked on 2026-11-28 against `next start` on port 3101 with a scratch copy of `example-profiles` (in `scratch/`, deleted afterwards) and a local listener in place of Ollama, in headless Chrome: the home page, the list of resumes, a finished resume's page, the printable page refusing a draft, "Add link" with an Indeed link, the paste box, and a running resume's progress. No console errors, no request outside the app, no posting text in the server log.
- Not seen: adding a link that is fetched. The fetcher refuses loopback addresses (Art. V.10), so it can't be answered by a local listener as the task said; an Indeed link, which is never requested, was added instead. The user decided the tests' fake fetcher covers it (see Notes).

## Rules it follows

- Art. V.3 as amended in 13.0.0 (the layers and their imports, enforced by lint), V.4 (the domain and the use cases assume no local filesystem, Ollama or long-lived process: those come through ports from the composition), V.7 (prompts in `src/use-cases/prompts/`), IX.2 (the domain and the use cases are tested, the model mocked), IX.4 (no new dependency), IX.5 (no port for `CvTextExtractor` or `PdfRenderer` yet), IX.6 (one commit per step, each green).

## Notes

- Decided 2026-11-28 (the user), choosing between bounded-context modules each with its own hexagon and hexagonal layers with contexts inside: "Layers first", with the tree shown above.
- Decided 2026-11-28 (the user): the order of the work is the implied-skill fix, then the sidebar and home page with the disabled features, then this task, then [view-profile](view-profile.md) in the new structure.
- The layer for the operations the UI starts is named `use-cases`, not `application`, so it isn't confused with a job application (`src/domain/job-application/`).
- Decided 2026-11-28 (the user), after the build, on the choices the task hadn't settled (asked only afterwards, which the user pointed out should have been asked first):
  - the run's steps and events, `FetchedPosting` and `ShownUpdate` stay in the domain, with the LLM port's `LlmProgress` alias and the fetcher port's re-export of `FetchedPosting` ("Domain, as built");
  - use cases answer an `Outcome` with three problems, `invalid`, `unknown` and `conflict`, which `src/app/http.ts` answers as 400, 404 and 409 ("Three problems");
  - `src/app/run.ts` and `src/app/archive.ts` stay as the routes' thin side of their use cases, and the integration tests stay in `src/app` ("Keep as built");
  - pages that only show data read the files through the composition, without a read use case, and F58's page does too ("Keep as built");
  - `src/lib` counts as UI in the lint rule ("UI, as built");
  - the fetch of a link is covered by the tests' fake fetcher; browser checks use an Indeed link or the paste box, since the fetcher refuses loopback addresses (Art. V.10) ("Tests are enough").
- Fixed 2026-11-28 (`242e004`): the build had flipped the order of the paste checks, so pasted text without its link answered 400 for its body even when the profile had problems. As the user chose ("Use case reads the body"), `pasteRun` and `pasteApplication` take the request's body and read it after the profile's check, as before F57; a test in `src/app/run.test.ts` keeps the order.
