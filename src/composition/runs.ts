import { randomUUID } from "node:crypto";
import { createJobFetcher } from "@/adapters/http/job-fetcher";
import { llmClient } from "@/composition/llm";
import { profileRepository } from "@/composition/profiles";
import { DEFAULT_TEMPLATE, templateRepository } from "@/composition/templates";
import { createArchiveOperations } from "@/use-cases/job-application/archive";
import { createReadHome } from "@/use-cases/job-application/resume-list";
import { createWatchHome } from "@/use-cases/job-application/watch-home";
import { onFilesChanged } from "@/composition/changes";
import { createUpdateOperations } from "@/use-cases/job-application/update";
import { createImpliedSkills } from "@/use-cases/profile/implied-skills";
import { createExecuteRun } from "@/use-cases/runs/execute";
import { createApplicationFolders } from "@/use-cases/runs/folders";
import { createRunOperations } from "@/use-cases/runs/operations";
import { createRunRegistry, type RunRegistry } from "@/use-cases/runs/registry";

// Builds the use cases with their adapters, the clock and new random IDs (Art. V.3): the only
// place that picks an implementation.

const now = () => new Date();

/** The application folders, made and written before a run reaches the model (F50). */
const folders = createApplicationFolders(profileRepository, now, randomUUID);

// One registry for the whole server, kept on globalThis so hot reload doesn't duplicate it.
const server = globalThis as typeof globalThis & { resumeRuns?: RunRegistry };

/** The server's runs in memory: the fetch queue, the run queue and the ended runs (F42). */
export function runRegistry(): RunRegistry {
  return (server.resumeRuns ??= createRunRegistry(
    createExecuteRun({ profiles: profileRepository, templates: templateRepository, llm: llmClient, template: DEFAULT_TEMPLATE, now }),
    (url, signal) => createJobFetcher().fetchPosting(url, signal),
    Date.now,
    folders,
  ));
}

export const runOperations = createRunOperations({ profiles: profileRepository, registry: runRegistry, folders });
export const archiveOperations = createArchiveOperations({ profiles: profileRepository, registry: runRegistry, now });
export const updateOperations = createUpdateOperations({ profiles: profileRepository, registry: runRegistry, newId: randomUUID });
export const readHome = createReadHome({ profiles: profileRepository, registry: runRegistry });
/** Pushes a profile's list to the open pages each time it changes (F53). */
export const watchHome = createWatchHome({ readHome, registry: runRegistry, onFilesChanged });
export const impliedSkills = createImpliedSkills({ profiles: profileRepository, registry: runRegistry });
