import { isApplicationId } from "@/domain/job-application/folder";
import { addSkill, impliedSkillOptions, type SkillPlacement } from "@/domain/profile/add-skill";
import { contentYaml, parseContentYaml } from "@/domain/resume/edit";
import { renderResume } from "@/domain/resume/render";
import { resumeFileSchema, type Inference } from "@/domain/resume/schema";
import { patchFrontmatter, stringifyFrontmatter } from "@/domain/shared/markdown/frontmatter";
import { validateMarkdownFile } from "@/domain/shared/markdown/validate";
import { checkResume } from "@/domain/verification/checks";
import { resumeStatus, verificationSchema, type Verification } from "@/domain/verification/schema";
import { withChecks } from "@/domain/verification/update";
import type { ProfileRepository } from "@/ports/profile-repository";
import type { TemplateRepository } from "@/ports/template-repository";

// What the user does while reviewing a resume (F16, F07, F17, F21, F24): decide implied skills,
// add one to the profile, dismiss a failed check, preview and save edits. Everything is read and
// written in the given profile only (Art. III.7), atomically (Art. IV.8).

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; problems: string[] };

export interface ResumeReviewDeps {
  profiles: () => ProfileRepository;
  templates: () => TemplateRepository;
  now: () => Date;
}

export function createResumeReview({ profiles, templates, now }: ResumeReviewDeps) {
  /** Reads resume.md and verification.md of an application of the given profile (Art. III.7). */
  async function loadReview(slug: string, id: string) {
    if (!isApplicationId(id)) throw new Error("Invalid application name");
    const store = profiles();

    const resumeSource = await store.readApplicationFile(slug, id, "resume.md");
    if (resumeSource === null) throw new Error("This application has no resume yet.");
    const resume = validateMarkdownFile(resumeFileSchema, "resume.md", resumeSource);
    if (!resume.ok) throw new Error("resume.md has problems. Fix the file first.");

    const verificationSource = await store.readApplicationFile(slug, id, "verification.md");
    const verification =
      verificationSource === null ? null : validateMarkdownFile(verificationSchema, "verification.md", verificationSource);
    if (verification && !verification.ok) throw new Error("verification.md has problems. Fix the file first.");

    return { store, resumeSource, resume: resume.data, verificationSource, verification: verification?.data ?? null };
  }

  /** Approves or rejects an implied skill (Art. II.3, F16), then updates the resume's status (F24). */
  async function decideInference(slug: string, id: string, skill: string, status: Inference["status"]): Promise<void> {
    const { store, resumeSource, resume, verification } = await loadReview(slug, id);
    if (!resume.inferences.some((i) => i.skill === skill)) throw new Error("Unknown implied skill");

    const inferences = resume.inferences.map((i) => (i.skill === skill ? { ...i, status } : i));
    await store.replaceApplicationFile(
      slug,
      id,
      "resume.md",
      patchFrontmatter(resumeSource, { inferences, status: resumeStatus({ inferences }, verification) }),
    );
  }

  /**
   * Adds an approved implied skill to the profile's skills.md as one bullet (Art. II.3, IV.9, F07).
   * Only called after the user confirmed it; `placement` is the heading chosen in the confirmation.
   */
  async function addSkillToProfile(slug: string, id: string, skill: string, placement: SkillPlacement): Promise<ActionResult> {
    if (typeof placement?.heading !== "string" || typeof placement.isNew !== "boolean") throw new Error("Invalid heading");
    const { store, resume } = await loadReview(slug, id);
    const profile = await store.loadProfile(slug);
    if (!profile.ok) return { ok: false, problems: ["Your profile has problems. Fix its files first."] };

    const skillsSource = profile.profile.skills.source;
    // The skill must still be offered, and the chosen heading is checked against the file as
    // it is now: both guard against a page that is older than the files.
    const next = impliedSkillOptions(resume, skillsSource, skill) ? addSkill(skillsSource, placement, skill) : null;
    if (next === null) return { ok: false, problems: ["Your profile or this resume changed. Reload the page."] };

    await store.replaceProfileFile(slug, "skills.md", next);
    return { ok: true };
  }

  /** Dismisses a verification failure as a false alarm, or restores it (Art. II.5), then updates the status. */
  async function setFailureDismissed(slug: string, id: string, index: number, where: string, dismissed: boolean): Promise<void> {
    const { store, resumeSource, resume, verificationSource, verification } = await loadReview(slug, id);
    // `where` guards against a page that is older than the file.
    if (!verification || verificationSource === null || verification.failures[index]?.where !== where) {
      throw new Error("The verification changed. Reload the page.");
    }

    const failures = verification.failures.map((f, i) => (i === index ? { ...f, dismissed } : f));
    await store.replaceApplicationFile(slug, id, "verification.md", patchFrontmatter(verificationSource, { failures }));
    const status = resumeStatus(resume, { ...verification, failures });
    if (status !== resume.status) {
      await store.replaceApplicationFile(slug, id, "resume.md", patchFrontmatter(resumeSource, { status }));
    }
  }

  /** Renders edited content for the live preview, without saving anything (F21). */
  async function previewResume(slug: string, id: string, yaml: string): Promise<ActionResult<{ html: string }>> {
    const parsed = parseContentYaml(yaml);
    if (!parsed.ok) return { ok: false, problems: parsed.error.problems };
    const { resume } = await loadReview(slug, id);
    const template = await templates().loadTemplate(resume.template);
    if (!template.ok) return { ok: false, problems: template.error.problems };
    const html = renderResume(template.template, {
      content: parsed.content,
      language: resume.language,
      inferences: resume.inferences,
    });
    return { ok: true, html };
  }

  /**
   * Saves edited content into resume.md and runs the deterministic checks again. The model
   * review becomes out of date, so the resume goes back to draft (Art. II.5, F21).
   */
  async function saveResume(slug: string, id: string, yaml: string): Promise<ActionResult> {
    const parsed = parseContentYaml(yaml);
    if (!parsed.ok) return { ok: false, problems: parsed.error.problems };
    const { store, resumeSource, resume, verificationSource, verification } = await loadReview(slug, id);
    const profile = await store.loadProfile(slug);
    if (!profile.ok) return { ok: false, problems: ["Your profile has problems. Fix its files first."] };

    const changed = contentYaml(parsed.content) !== contentYaml(resume);
    const next = withChecks(verification, checkResume(profile.profile, parsed.content), now().toISOString(), changed);
    await store.replaceApplicationFile(
      slug,
      id,
      "resume.md",
      patchFrontmatter(resumeSource, { ...parsed.content, status: resumeStatus(resume, next) }),
    );
    await writeVerification(store, slug, id, verificationSource, next);
    return { ok: true };
  }

  async function writeVerification(
    store: ProfileRepository,
    slug: string,
    id: string,
    previousSource: string | null,
    next: Verification,
  ): Promise<void> {
    if (previousSource === null) await store.addApplicationFile(slug, id, "verification.md", stringifyFrontmatter(next));
    else await store.replaceApplicationFile(slug, id, "verification.md", patchFrontmatter(previousSource, next));
  }

  return { decideInference, addSkillToProfile, setFailureDismissed, previewResume, saveResume };
}

export type ResumeReview = ReturnType<typeof createResumeReview>;
