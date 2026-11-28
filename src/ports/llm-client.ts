import { z } from "zod";
import type { ModelProgress } from "../domain/run/events";

// The model interface pipeline steps depend on. The Ollama implementation lives in
// src/adapters; tests use fakes (Art. IX.2).

/** One structured call to the model (Art. V.6). */
export interface LlmRequest<T> {
  system: string;
  prompt: string;
  /** Shape of the reply: sent to the model as a JSON schema, then used to validate the reply. */
  schema: z.ZodType<T>;
  /** Use a low value for extraction and verification (Art. V.6). */
  temperature: number;
  /** Called while the model works, so the UI can show it is alive (Art. V.8). */
  onProgress?: (progress: LlmProgress) => void;
  /** Aborted when the user cancels the run; the call then fails as `cancelled` (F32). */
  signal?: AbortSignal;
}

/** How far a call is: the model thinks first (when it has a thinking mode), then writes the reply. */
/** What the model is doing while it answers (Art. V.8). */
export type LlmProgress = ModelProgress;

export interface LlmClient {
  /** The configured model name, recorded in generated files. */
  readonly model: string;
  /** Size of the model's context window in tokens (OLLAMA_NUM_CTX). */
  readonly contextTokens: number;
  generate<T>(request: LlmRequest<T>): Promise<T>;
}

export type LlmErrorKind = "unreachable" | "timeout" | "context" | "ollama" | "invalid-output" | "cancelled";

/** A failed model call. Messages never include prompt or reply text (Art. III.4). */
export class LlmError extends Error {
  readonly kind: LlmErrorKind;

  constructor(kind: LlmErrorKind, message: string) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
  }
}

/** Parses the model's JSON reply and validates it against the request schema. */
export function parseLlmReply<T>(schema: z.ZodType<T>, reply: string): T {
  let data: unknown;
  try {
    data = JSON.parse(reply);
  } catch {
    throw new LlmError("invalid-output", "The model's reply is not valid JSON.");
  }

  const result = schema.safeParse(data);
  if (!result.success) {
    const problems = result.error.issues.map((issue) =>
      issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message,
    );
    throw new LlmError("invalid-output", `The model's reply doesn't match the expected structure: ${problems.join("; ")}`);
  }
  return result.data;
}
