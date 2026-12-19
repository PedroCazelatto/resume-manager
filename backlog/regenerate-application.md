---
title: Regenerate the resume with a change request
id: F27
version: future version
---

## Problem

The first resume for a posting may not be what the user wants, and the only way to get another is to start a new application.

## Behaviour

- An application has exactly one current resume. "Regenerate" asks for a change request, in the user's words, saying what should be different; it can't be started without one.
- The model writes a new resume from the current one, the change request, the profile, the posting and the analysis, then verification runs as in a normal run.
- Before the new resume is written, the current `resume.md` and `verification.md` are moved into the application's `archive/<NN>/` folder. Nothing is deleted.
- The application page lists "Previous versions" with their date and the change request that replaced them. Each opens read-only with its preview, and can be printed if it was ready.
- A change request can't add facts: it guides selection and wording only.

## Acceptance criteria

- [ ] Regenerating twice leaves `archive/01/` and `archive/02/` with the earlier files, and `resume.md` is the newest.
- [ ] The new `resume.md` records the request in `change_request`.
- [ ] An empty change request is refused.
- [ ] A request such as "say I know Go" does not add Go unless the profile supports it: the prompt forbids it (prompt test), and verification flags it if the model does it anyway.
- [ ] An archived version can be viewed and, if ready, printed; it can't be edited or restored.
- [ ] If the run fails after archiving, the application shows as incomplete and "Try again" finishes the regeneration.
- [ ] `npm run typecheck`, `npm run lint` and `npm test` pass; new core logic has unit tests with the model mocked (Art. IX).
- [ ] This task is marked done as the backlog's rules say (Art. X.2): its decisions that still hold move to `decisions.md`, links to it become plain text, its file is deleted, and `backlog/index.md` lists it among the finished tasks.

## Technical notes

- New prompt `src/use-cases/prompts/revise-resume.ts` and step `src/use-cases/pipeline/revise-resume.ts`, with the same reply schema as `tailorResume` (`src/use-cases/pipeline/tailor-resume.ts`).
- `ProfileRepository` gains a method that moves the two files into the next `archive/<NN>/` (two digits, starting at `01`) and one that reads an archived file.
- Runs through the queue as a new run kind (F42 (Queue runs and track them on the server)); keep the change request with the run so "Try again" can reuse it.
- New route `src/app/applications/[id]/versions/[n]/page.tsx` for the read-only view.
- Art. IV.3 and IV.5 (the `archive/` folder and `change_request`), Art. VI (regeneration archives first; Article II applies to the request), Art. II.1, II.7 (the change request is delimited in the prompt).

## Depends on

- F42 (Queue runs and track them on the server).

## Decisions

- Decided 2026-11-15: one resume per application; regenerating needs a change request; the previous resume is archived and stays viewable and printable.
- Decided 2026-11-15: no restore of an archived version.
- Decided 2026-12-05 (the user): a plain "Regenerate", with no change request and analysing again, is built first as F64 (Regenerate a done resume from the current profile), with constitution 16.0.0 making the change request optional and archiving `analysis.md` too. F64 built (decision 41): the `regenerate` run kind and its "Regenerate" action on a done resume, `ProfileRepository.archiveApplicationFiles` (the move into the next `archive/<NN>/`, `nextArchiveFolder` in `src/domain/job-application/folder.ts`), the archiving when the run starts, and "Try again" after a failure. This task keeps the change request and the "Previous versions" view, and needs revising against F64 before it is built.
- Decided 2026-12-18 (the user), in F79 (Redo a step of a resume, alone or with the steps after it), decision 54: "Regenerate" redoes only the resume and its verification, keeping `analysis.md`, and a redo moves only the files it replaces into `archive/<NN>/`, so an archive folder may hold one or two files. The "Previous versions" view needs revising against F79 too.
