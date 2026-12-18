import { ollamaSettings } from "@/adapters/config";
import { createOllamaClient } from "@/adapters/ollama/ollama-client";
import type { LlmClient } from "@/ports/llm-client";
import { createModelGate, type ModelGate } from "@/use-cases/model-gate";

// One gate for the whole server, kept on globalThis like the run registry, so every model call
// takes its turn and the browser extension's go first (F45).
const server = globalThis as typeof globalThis & { resumeModelGate?: ModelGate };
const gate = (server.resumeModelGate ??= createModelGate());

/** The model for the runs in the queue (F42). */
export function llmClient() {
  return gate.client(createOllamaClient(ollamaSettings()), "queue");
}

/**
 * One turn at the model for the browser extension, ahead of the queue (F45): every call `work`
 * makes follows the one before at once, with no waiting call in between (F77).
 */
export function withExtensionModel<T>(work: (llm: LlmClient) => Promise<T>): Promise<T> {
  return gate.turn(createOllamaClient(ollamaSettings()), "first", work);
}
