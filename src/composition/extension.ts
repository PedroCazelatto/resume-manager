import { withExtensionModel } from "@/composition/llm";
import { profileRepository } from "@/composition/profiles";
import { runOperations } from "@/composition/runs";
import { createActOnPage } from "@/use-cases/extension/act-on-page";

/**
 * "Use this page" in the browser extension's side panel (F45, F77), in one turn at the model
 * ahead of the queue.
 */
export const actOnPage = createActOnPage({ withModel: withExtensionModel, profiles: profileRepository, enqueuePasted: runOperations.enqueuePasted });
