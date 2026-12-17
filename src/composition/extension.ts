import { extensionLlmClient } from "@/composition/llm";
import { runOperations } from "@/composition/runs";
import { createActOnPage } from "@/use-cases/extension/act-on-page";

/** "Use this page" in the browser extension's side panel (F45), with the extension's model, ahead of the queue. */
export const actOnPage = createActOnPage({ llm: extensionLlmClient, enqueuePasted: runOperations.enqueuePasted });
