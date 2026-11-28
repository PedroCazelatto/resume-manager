---
title: Cancel a running generation
id: F32
version: implemented
reported: 2026-11-14
---

## What it does

- An X icon button (accessible name "Cancel") sits next to the running step wherever a run's steps are shown: the Runs list on the home page, "Try again" on the application page, and "Verify again" on the application page. It replaced the "Cancel" button ([runs-list-changes](runs-list-changes.md)).
- Cancelling stops the model call in Ollama, not only the page: the app closes its connection to Ollama, which makes Ollama stop generating.
- The run ends as `cancelled` and the next waiting run starts. A run that is between two steps stops before the next one.
- Files of finished steps stay saved. Nothing is deleted or offered for deletion.
- A cancelled run that has an application folder links to it from the Runs list; the application page offers "Try again", which skips the finished steps, as with a failed run. The application page reloads its content when the run ends, also when it was cancelled ([runs-list-changes](runs-list-changes.md)).
- A new run cancelled before its application was saved has "Try again" in the Runs list, which queues its posting again; see [try-again-failed-run](try-again-failed-run.md).
- A cancelled run keeps its steps in the Runs list, as it left them; see [run-queue](run-queue.md). It has no X, and has the archive button ([runs-list-changes](runs-list-changes.md)).
- Cancelling is not an error: the Runs list says "cancelled", and the page that was following the run says "This run was cancelled. The finished steps stay saved." No error message is shown or stored.
- A waiting run is cancelled the same way, with its X, at once: it never starts and stays listed as "cancelled", with "Try again" ([runs-list-changes](runs-list-changes.md)). On the application page the X sits next to "Waiting for another run to finish…". A link in the fetch queue is not cancelled but removed: its X ("Remove link") takes it off the list, and nothing of it is kept.

## Where it lives

- `src/ports/llm-client.ts`: `signal` on `LlmRequest` and the `cancelled` kind of `LlmError`; `src/use-cases/pipeline/llm.ts`: `stopIfCancelled`, which the pipeline calls before each step.
- `src/adapters/ollama/ollama-client.ts`: the request's signal is combined with the idle-timeout signal (`AbortSignal.any`) and handed to fetch; an abort from the request's signal becomes `LlmError("cancelled")`, an idle timeout stays `timeout`.
- `src/use-cases/pipeline/run.ts`, `verify.ts`, `analyse-posting.ts`, `tailor-resume.ts`, `review-resume.ts`: accept the signal and pass it on to the model call.
- `src/domain/run/queue.ts`: `cancelRun` (status `cancelled`, no error; for the running run and, since [runs-list-changes](runs-list-changes.md), a waiting one) and the stream's `cancelled` event; `stopAction` says what a row's X does.
- `src/use-cases/runs/registry.ts`: the registry keeps the running run's `AbortController` and hands its signal to the executor; `remove` aborts it for a running run. The run becomes `cancelled` only when its work has stopped, so two runs never use the model at once. A waiting run becomes `cancelled` at once.
- `src/use-cases/runs/operations.ts`: the executor passes the signal to `runApplication` and `verifyApplication`.
- `DELETE /api/runs/[runId]`: 204 for a waiting run (cancelled at once; its stream ends with `cancelled`) and for a link in the fetch queue (removed), 202 for the running run (cancelling; its stream ends with `cancelled`), 409 for a run that has already ended, 404 for an unknown or another profile's run.
- `src/components/use-run.tsx`: `useRun().cancel`, `.cancelling` and `.cancelled`; `RunProgress` shows the X and the cancelled line. `cancel` is also what the X on the waiting line calls; the X is disabled while cancelling.

## Tests

- `src/adapters/ollama/ollama-client.test.ts`: the signal reaches the client's fetch; an abort before or in the middle of the stream becomes `cancelled`; an idle timeout is still `timeout`.
- `src/use-cases/pipeline/run.test.ts` ("cancelling a run"): the signal reaches every model call; no call when already cancelled; the run stops before the next step and keeps the saved files; a cancelled run continues with "Try again" without analysing again; "Verify again" stops before the review.
- `src/domain/run/queue.test.ts`: a cancelled run has no error, ends with the `cancelled` event, lets the next one start and counts as finished; a cancelled waiting run stays listed with "Try again"; failed rows have no X.
- `src/use-cases/runs/registry.test.ts` ("cancelling the running run"): the signal is aborted, the run ends as `cancelled` and the next one starts; the next one waits until the cancelled one has really stopped; the application ID is kept; a run that still got to its end is `done`; another profile can't cancel it. In "trying a run without an application again": a run cancelled in its first step can be tried again.
- Checked by hand on 2026-11-15 with the real model: two runs queued, the running one cancelled after 30 seconds. Its status was `cancelled` within the same second, Ollama's log showed the chat call ending at that moment, the second run started by itself, and Ollama answered a new call at once.

## Rules it follows

- Art. IV.8 (cancelling deletes and overwrites nothing).
- Art. VI (each step's output is saved, so a cancelled run resumes from the last completed step).
- Art. V.3 (the signal is a plain value in core; only the adapter touches the network).
- Art. III.7 (a run can only be cancelled by its own profile).
- Art. III.4 (the cancelled message carries no prompt or reply text).

## Notes

- Decided 2026-11-15: cancelling keeps what was saved and offers "Try again"; it never deletes or asks to delete.
- The home form shows no progress since [run-queue](run-queue.md); its runs are cancelled from the Runs list below it.
- Decided 2026-11-16: a run cancelled while its first step is running has no application folder yet, but the server keeps its posting and language with the run, so the Runs list offers "Try again" (until the app restarts).
- Decided 2026-11-16: a waiting run can be removed from the application page too, not only from the Runs list.
- A run cancelled after its last model call has returned finishes normally and is listed as finished.
- Decided 2026-11-17, built 2026-11-21: the running run's "Cancel" becomes an X icon button, which also cancels runs waiting in the queue ([runs-list-changes](runs-list-changes.md)). The trash button decided the same day became an archive button: a cancelled run is archived, never deleted.
