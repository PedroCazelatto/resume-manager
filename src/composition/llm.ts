import { ollamaSettings } from "@/adapters/config";
import { createOllamaClient } from "@/adapters/ollama/ollama-client";
import { createModelGate, type ModelGate } from "@/use-cases/model-gate";

// One gate for the whole server, kept on globalThis like the run registry, so every model call
// takes its turn and the browser extension's go first (F45).
const server = globalThis as typeof globalThis & { resumeModelGate?: ModelGate };
const gate = (server.resumeModelGate ??= createModelGate());

/** The model for the runs in the queue (F42). */
export function llmClient() {
  return gate.client(createOllamaClient(ollamaSettings()), "queue");
}

/** The model for the browser extension, whose calls go ahead of the queue's (F45). */
export function extensionLlmClient() {
  return gate.client(createOllamaClient(ollamaSettings()), "first");
}
