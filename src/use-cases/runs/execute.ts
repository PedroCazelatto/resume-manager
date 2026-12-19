import type { LlmClient } from "@/ports/llm-client";
import { LlmError } from "@/ports/llm-client";
import { isVerifyRun } from "@/domain/run/queue";
import { redoOf } from "@/domain/run/redo";
import type { ProfileRepository } from "@/ports/profile-repository";
import type { TemplateRepository } from "@/ports/template-repository";
import { runApplication } from "@/use-cases/pipeline/run";
import { redoVerification, verifyApplication } from "@/use-cases/pipeline/verify";
import { writeImpliedSkill } from "@/use-cases/profile/write-skill";
import type { AppRun, ExecuteRun } from "@/use-cases/runs/registry";

export interface ExecuteRunDeps {
  profiles: () => ProfileRepository;
  templates: () => TemplateRepository;
  llm: () => LlmClient;
  /** The country template every resume uses for now (F11). */
  template: string;
  now: () => Date;
}

/**
 * Does the work of one queued run for its profile: the pipeline, "Verify again" (F42) and "Fix and
 * verify again" (F68), "Regenerate" (F64), the redo of a step (F79), or an approved skill (F63).
 */
export function createExecuteRun({ profiles, templates, llm, template, now }: ExecuteRunDeps): ExecuteRun {
  return async (run: AppRun, send, signal) => {
    const store = profiles();
    const slug = run.profile;
    const loaded = await store.loadProfile(slug);
    if (!loaded.ok) throw new Error("Fix the profile's problems first.");
    // Every file belongs to the run's profile (Art. III.7).
    const files = {
      read: (id, file) => store.readApplicationFile(slug, id, file),
      add: (id, file, content) => store.addApplicationFile(slug, id, file, content),
      replace: (id, file, content) => store.replaceApplicationFile(slug, id, file, content),
      archive: async (id, names) => {
        await store.archiveApplicationFiles(slug, id, names);
      },
    } satisfies Parameters<typeof runApplication>[0]["files"];
    // The application's folder and job.md were made before the run reached the model (F50).
    const id = run.applicationId;

    try {
      const { start } = run.input;
      if ("skill" in start) {
        await writeImpliedSkill({ llm: llm(), store, slug, skill: start.skill, signal });
        return;
      }
      if (id === undefined) throw new Error("This run has no application folder. Add its link again.");
      // "Regenerate" and the other redos archive the files they replace just before they write
      // their own, so nothing changes while they wait or until the model answers (Art. VI, F79).
      const redo = redoOf(run.kind);
      if (isVerifyRun(run.kind)) {
        await verifyApplication({ llm: llm(), profile: loaded.profile, files, id, now, send, signal });
      } else if (redo?.step === "review" || redo?.step === "fix") {
        await redoVerification({ llm: llm(), profile: loaded.profile, files, id, now, send, signal }, { ...redo, step: redo.step });
      } else {
        await runApplication({
          llm: llm(),
          profile: loaded.profile,
          files,
          loadTemplate: (country) => templates().loadTemplate(country),
          template,
          start: { id },
          now,
          send,
          signal,
          ...(redo ? { redo: { ...redo, step: redo.step } } : {}),
        });
      }
    } catch (error) {
      // Unexpected errors carry file paths at most, never profile or posting text (Art. III.4).
      if (!(error instanceof LlmError)) console.error(error);
      throw error;
    }
  };
}
