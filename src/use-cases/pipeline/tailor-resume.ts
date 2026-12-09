import { stringify } from "yaml";
import { z } from "zod";
import type { Analysis } from "../../domain/job-application/schemas";
import { type LlmClient, type LlmRequest } from "../../ports/llm-client";
import { generateWithWarning } from "./llm";
import type { Profile } from "../../domain/profile/profile";
import { listsSkill } from "../../domain/profile/add-skill";
import { isRejected, profileFilesForModel, rejectedSkills } from "../../domain/profile/rejected";
import { buildTailorResumePrompt, tailorResumeSystem } from "../prompts/tailor-resume";
import { experienceNewestFirst } from "../../domain/resume/order";
import { resumeContentSchema, type ResumeContent, type ResumeFile } from "../../domain/resume/schema";
import type { ResumeTemplate } from "../../domain/template/template";

/**
 * Shape of the model's reply: the resume content minus the contact block (copied from
 * personal.md by code), plus the inferred skills. Sources can only be real profile files.
 */
export function tailorReplySchema(profileFiles: [string, ...string[]]) {
  const sources = z.array(z.enum(profileFiles));
  const shape = resumeContentSchema.shape;
  const withSources = <T extends z.ZodRawShape>(item: z.ZodObject<T>) => item.extend({ sources });
  const extra = withSources(shape.extras.shape.availability.element);
  return z.object({
    labels: shape.labels,
    summary: shape.summary,
    summary_sources: sources,
    skills: shape.skills,
    experience: z.array(withSources(shape.experience.element)),
    education: z.array(withSources(shape.education.element)),
    projects: z.array(withSources(shape.projects.element)),
    certifications: z.array(withSources(shape.certifications.element)),
    languages: z.array(withSources(shape.languages.element)),
    extras: z.object({
      volunteering: z.array(extra),
      award: z.array(extra),
      publication: z.array(extra),
      interest: z.array(extra),
      availability: z.array(extra),
      other: z.array(extra),
    }),
    inferences: z.array(
      z.object({
        skill: z.string().min(1),
        sources: z.array(z.enum(profileFiles)).min(1),
        reason: z.string().min(1),
        /** The skills group the skill goes in; it only places the skill and is not saved (F54). */
        category: z.string().min(1),
      }),
    ),
  });
}

const key = (text: string) => text.trim().toLowerCase();

/**
 * Adds each implied skill that no item of `skills` names (trimmed, case-insensitive) at the end
 * of the group its category names, or in a new group at the end of `skills`. The skill stays a
 * pending inference, so the render holds it back by this name until it is approved (Art. II.3, F54).
 */
export function placeImpliedSkills(
  skills: ResumeContent["skills"],
  inferences: { skill: string; category: string }[],
): ResumeContent["skills"] {
  const placed = skills.map((group) => ({ ...group, items: [...group.items] }));
  for (const { skill, category } of inferences) {
    if (placed.some((group) => group.items.some((item) => key(item) === key(skill)))) continue;
    const group = placed.find((g) => key(g.category) === key(category));
    if (group) group.items.push(skill);
    else placed.push({ category, items: [skill] });
  }
  return placed;
}

/**
 * The model's skills and implied skills without the ones the user rejected, should it propose one
 * anyway (Art. II.3, F63): a rejected implied skill is dropped, and so is a skills item of a
 * rejected name, unless skills.md lists it, which would make it a stated skill.
 */
export function dropRejected<I extends { skill: string }>(
  skills: ResumeContent["skills"],
  inferences: readonly I[],
  rejected: readonly string[],
  skillsSource: string,
): { skills: ResumeContent["skills"]; inferences: I[] } {
  const dropped = (name: string) => isRejected(rejected, name) && !listsSkill(skillsSource, name);
  return {
    skills: skills.map((group) => ({ ...group, items: group.items.filter((item) => !dropped(item)) })).filter((group) => group.items.length > 0),
    inferences: inferences.filter((inference) => !isRejected(rejected, inference.skill)),
  };
}

export interface TailorResumeInput {
  llm: LlmClient;
  profile: Profile;
  posting: string;
  analysis: Analysis;
  template: ResumeTemplate;
  now: () => Date;
  onProgress?: LlmRequest<unknown>["onProgress"];
  /** Called before the model call when the prompt takes more than half of the context window (F40). */
  onWarning?: (message: string) => void;
  signal?: AbortSignal;
}

/**
 * Pipeline step 4: writes the resume content in English as a draft, with implied skills pending,
 * and the experience from the most recent job to the oldest (F13, F16, F51, F54, F63, F75).
 */
export async function tailorResume({
  llm,
  profile,
  posting,
  analysis,
  template,
  now,
  onProgress,
  onWarning,
  signal,
}: TailorResumeInput): Promise<ResumeFile> {
  const files = profileFilesForModel(profile);
  const rejected = rejectedSkills(profile);
  const paths = files.map((f) => f.file) as [string, ...string[]];

  const reply = await generateWithWarning(
    llm,
    {
      system: tailorResumeSystem({ maxPages: template.maxPages, rejected }),
      prompt: buildTailorResumePrompt({
        files,
        posting,
        analysis: stringify({ requirements: analysis.requirements, keywords: analysis.keywords }, { lineWidth: 0 }),
        rules: template.rules,
        layout: template.layout,
        maxPages: template.maxPages,
        rejected,
      }),
      schema: tailorReplySchema(paths),
      temperature: 0.3,
      onProgress,
      signal,
    },
    onWarning,
  );

  const personal = profile.personal.data;
  const { inferences: proposed, ...content } = reply;
  const kept = dropRejected(content.skills, proposed, rejected, profile.skills.source);
  const inferences = kept.inferences;
  // A skill the model wrote under another name stays in "skills" and goes through the model review
  // like any other skill; the implied one is added under its own name, pending (Art. II.3, II.5, F54).
  const skills = placeImpliedSkills(kept.skills, inferences);

  return {
    generated_at: now().toISOString(),
    model: llm.model,
    template: template.country,
    // Every resume is written in English for now, whatever the posting's language (Art. VIII.1).
    language: "en",
    status: "draft",
    // The category only places the skill; resume.md doesn't keep it (F54).
    inferences: inferences.map(({ skill, sources, reason }) => ({ skill, sources, reason, status: "pending" as const })),
    // Copied from personal.md as written, so the model can't alter contact details.
    name: personal.name,
    contact: {
      email: personal.email,
      ...(personal.phone ? { phone: personal.phone } : {}),
      location: { city: personal.location.city, country: personal.location.country },
      ...(personal.work_authorisation ? { work_authorisation: personal.work_authorisation } : {}),
      links: (personal.links ?? []).map(({ label, url }) => ({ label, url })),
    },
    ...content,
    skills,
    // Most recent job first, whatever order the model wrote (F75).
    experience: experienceNewestFirst(content.experience),
  };
}
