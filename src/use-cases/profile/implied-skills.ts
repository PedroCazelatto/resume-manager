import { jobHeading } from "@/domain/job-application/job";
import { jobSchema } from "@/domain/job-application/schemas";
import { listProfileFiles } from "@/domain/profile/profile";
import { addRejected, rejectedSkills, skillKey } from "@/domain/profile/rejected";
import { decideSkill, impliedSkillRows, type ImpliedSkillRow } from "@/domain/resume/implied-skills";
import { resumeFileSchema, type ResumeFile } from "@/domain/resume/schema";
import { citedFileTexts } from "@/domain/resume/sources";
import { patchFrontmatter } from "@/domain/shared/markdown/frontmatter";
import { validateMarkdownFile } from "@/domain/shared/markdown/validate";
import { resumeStatus, verificationSchema } from "@/domain/verification/schema";
import type { ProfileRepository } from "@/ports/profile-repository";
import { fail, ok, type Outcome } from "@/use-cases/outcome";
import type { RunRegistry } from "@/use-cases/runs/registry";

// The home page's "Implied skills" card (Art. II.3, F63): the pending implied skills of the
// profile's resumes, each decided once for every resume where it waits. Approving writes it into
// skills.md in the background, through the run queue; rejecting adds it to skills.md's
// `rejected` list. Only the given profile is read and written (Art. III.7), atomically (Art. IV.8).

export interface ImpliedSkillsDeps {
  profiles: () => ProfileRepository;
  registry: () => RunRegistry;
}

/** What the card shows: its rows, and the text of the profile files they cite (F18, decision 31). */
export interface ImpliedSkills {
  rows: ImpliedSkillRow[];
  files: Record<string, string | null>;
}

/** A resume of the profile that has a valid resume.md. */
interface SavedResume {
  id: string;
  title: string;
  source: string;
  resume: ResumeFile;
  /** resume.md's status as its checks say it, or null when verification.md isn't there or valid. */
  status: ResumeFile["status"] | null;
}

export function createImpliedSkills({ profiles, registry }: ImpliedSkillsDeps) {
  const invalidProfile = () => fail("invalid", "Fix the profile's problems first.");
  const notPending = () => fail("conflict", "This skill isn't waiting for a decision any more. Reload the page.");

  /** The profile's resumes whose resume.md is valid; the others have their problems shown on their pages. */
  async function savedResumes(slug: string): Promise<SavedResume[]> {
    const store = profiles();
    const ids = await store.listApplications(slug);
    const read = await Promise.all(
      ids.map(async (id): Promise<SavedResume | null> => {
        const [jobSource, source, verificationSource] = await Promise.all([
          store.readApplicationFile(slug, id, "job.md"),
          store.readApplicationFile(slug, id, "resume.md"),
          store.readApplicationFile(slug, id, "verification.md"),
        ]);
        if (source === null) return null;
        const resume = validateMarkdownFile(resumeFileSchema, "resume.md", source);
        if (!resume.ok) return null;
        const job = jobSource === null ? null : validateMarkdownFile(jobSchema, "job.md", jobSource);
        const verification =
          verificationSource === null ? null : validateMarkdownFile(verificationSchema, "verification.md", verificationSource);
        return {
          id,
          title: job?.ok ? jobHeading(job.data, id) : id,
          source,
          resume: resume.data,
          status: verification?.ok ? resumeStatus(verification.data) : null,
        };
      }),
    );
    return read.filter((resume) => resume !== null);
  }

  /** Decides the skill in every resume where it waits; answers how many resumes changed. */
  async function decide(slug: string, resumes: readonly SavedResume[], skill: string, status: "approved" | "rejected") {
    const store = profiles();
    let changed = 0;
    for (const saved of resumes) {
      const inferences = decideSkill(saved.resume.inferences, skill, status);
      if (inferences === null) continue;
      // The status is brought up to date too: a pending skill no longer keeps a resume a draft.
      const patch = saved.status === null ? { inferences } : { inferences, status: saved.status };
      await store.replaceApplicationFile(slug, saved.id, "resume.md", patchFrontmatter(saved.source, patch));
      changed += 1;
    }
    return changed;
  }

  /** The newest spelling of a skill that waits for a decision, or null. */
  function pendingName(resumes: readonly SavedResume[], skill: string): string | null {
    const rows = impliedSkillRows(resumes.map(({ id, title, resume }) => ({ id, title, generatedAt: resume.generated_at, inferences: resume.inferences })));
    return rows.find((row) => skillKey(row.skill) === skillKey(skill))?.skill ?? null;
  }

  return {
    /** The card's rows, one per pending skill, and the files they cite. */
    async read(slug: string): Promise<Outcome<ImpliedSkills>> {
      const loaded = await profiles().loadProfile(slug);
      if (!loaded.ok) return invalidProfile();
      const resumes = await savedResumes(slug);
      const rows = impliedSkillRows(
        resumes.map(({ id, title, resume }) => ({ id, title, generatedAt: resume.generated_at, inferences: resume.inferences })),
      );
      return ok({ rows, files: citedFileTexts(rows, listProfileFiles(loaded.profile)) });
    },

    /**
     * Approves a skill in every resume where it waits, so it appears in them, and queues the run
     * that writes it into skills.md (F63). Answers that run.
     */
    async approve(slug: string, skill: string): Promise<Outcome<{ runId: string }>> {
      if (typeof skill !== "string" || skill.trim() === "") return fail("invalid", "Name the skill.");
      const loaded = await profiles().loadProfile(slug);
      if (!loaded.ok) return invalidProfile();
      const resumes = await savedResumes(slug);
      const name = pendingName(resumes, skill);
      if (name === null) return notPending();
      await decide(slug, resumes, name, "approved");
      return ok({ runId: registry().enqueue(slug, "skill", { start: { skill: name } }) });
    },

    /**
     * Rejects a skill in every resume where it waits, so it stays out of them, and adds it to
     * skills.md's `rejected` list, which the model never proposes again (Art. II.3, F63).
     */
    async reject(slug: string, skill: string): Promise<Outcome> {
      if (typeof skill !== "string" || skill.trim() === "") return fail("invalid", "Name the skill.");
      const store = profiles();
      const loaded = await store.loadProfile(slug);
      if (!loaded.ok) return invalidProfile();
      const resumes = await savedResumes(slug);
      const name = pendingName(resumes, skill);
      if (name === null) return notPending();
      const skills = addRejected(loaded.profile.skills.source, rejectedSkills(loaded.profile), name);
      if (skills !== null) await store.replaceProfileFile(slug, "skills.md", skills);
      await decide(slug, resumes, name, "rejected");
      return ok();
    },

    /** "Try again" on a skill run that failed (F63). */
    retry(slug: string, runId: string): Outcome<{ runId: string }> {
      const result = registry().retrySkill(slug, runId);
      if (result === "unknown") return fail("unknown", "Unknown run.");
      if (result === "refused") return fail("conflict", "This skill can't be tried again.");
      return ok(result);
    },
  };
}

export type ImpliedSkillsOperations = ReturnType<typeof createImpliedSkills>;
