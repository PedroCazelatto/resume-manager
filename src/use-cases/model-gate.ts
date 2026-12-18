import { LlmError, type LlmClient, type LlmRequest } from "../ports/llm-client";

// One model call at a time, whoever makes it (F45). The resumes in the queue already take turns
// (decision 2); the browser extension's calls go ahead of them, because the user is waiting on
// the page: such a call runs as soon as the model's current call ends, between two steps of a
// running resume if one is running. A resume's step that waits behind it counts the wait in its
// time (decision 39).

/** `first` is the extension's; `queue` is every other call. */
export type ModelPriority = "first" | "queue";

export interface ModelGate {
  /** The same client, whose calls wait their turn at the gate with this priority. */
  client(llm: LlmClient, priority: ModelPriority): LlmClient;
  /**
   * Waits for one turn with this priority, then lets `work` make every call it needs with `llm`
   * before anyone else gets the model, so nothing slips in between them (F77: the extension's
   * page-kind call, then filling the form).
   */
  turn<T>(llm: LlmClient, priority: ModelPriority, work: (llm: LlmClient) => Promise<T>): Promise<T>;
}

export function createModelGate(): ModelGate {
  let busy = false;
  const waiting: Record<ModelPriority, (() => void)[]> = { first: [], queue: [] };

  /** Waits until the gate is free, or throws once `signal` aborts first (F32). */
  function enter(priority: ModelPriority, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(new LlmError("cancelled", "The run was cancelled."));
    if (!busy) {
      busy = true;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const turn = () => {
        signal?.removeEventListener("abort", abort);
        resolve();
      };
      const abort = () => {
        const queue = waiting[priority];
        const at = queue.indexOf(turn);
        if (at !== -1) queue.splice(at, 1);
        reject(new LlmError("cancelled", "The run was cancelled."));
      };
      waiting[priority].push(turn);
      signal?.addEventListener("abort", abort, { once: true });
    });
  }

  function leave() {
    const next = waiting.first.shift() ?? waiting.queue.shift();
    if (next) next();
    else busy = false;
  }

  return {
    async turn(llm, priority, work) {
      await enter(priority);
      try {
        return await work(llm);
      } finally {
        leave();
      }
    },

    client(llm, priority) {
      return {
        get model() {
          return llm.model;
        },
        get contextTokens() {
          return llm.contextTokens;
        },
        async generate<T>(request: LlmRequest<T>): Promise<T> {
          await enter(priority, request.signal);
          try {
            return await llm.generate(request);
          } finally {
            leave();
          }
        },
      };
    },
  };
}
