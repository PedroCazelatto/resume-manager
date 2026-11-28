"use server";

import { revalidatePath } from "next/cache";
import type { SkillPlacement } from "@/domain/profile/add-skill";
import type { Inference } from "@/domain/resume/schema";
import type { ActionResult } from "@/use-cases/job-application/resume-review";
import { profileRepository } from "@/composition/profiles";
import { resumeReview } from "@/composition/resume";
import { readSelectedProfile } from "@/app/profiles";

// The resume page's server actions (Art. V.3): each reads the selected profile from its cookie,
// calls the use case (src/use-cases/job-application/resume-review.ts), and refreshes the page
// when it changed a file.

async function selected(): Promise<string> {
  const slug = await readSelectedProfile((await profileRepository().listProfiles()).slugs);
  if (!slug) throw new Error("Choose a profile first.");
  return slug;
}

/** Approves or rejects an implied skill (Art. II.3, F16), then updates the resume's status (F24). */
export async function decideInference(id: string, skill: string, status: Inference["status"]): Promise<void> {
  await resumeReview.decideInference(await selected(), id, skill, status);
  revalidatePath(`/applications/${id}`);
}

/** Adds an approved implied skill to the profile's skills.md once the user confirmed it (Art. II.3, IV.9, F07). */
export async function addSkillToProfile(id: string, skill: string, placement: SkillPlacement): Promise<ActionResult> {
  const result = await resumeReview.addSkillToProfile(await selected(), id, skill, placement);
  if (result.ok) revalidatePath(`/applications/${id}`);
  return result;
}

/** Dismisses a verification failure as a false alarm, or restores it (Art. II.5). */
export async function setFailureDismissed(id: string, index: number, where: string, dismissed: boolean): Promise<void> {
  await resumeReview.setFailureDismissed(await selected(), id, index, where, dismissed);
  revalidatePath(`/applications/${id}`);
}

/** Renders edited content for the live preview, without saving anything (F21). */
export async function previewResume(id: string, yaml: string): Promise<ActionResult<{ html: string }>> {
  return resumeReview.previewResume(await selected(), id, yaml);
}

/** Saves edited content into resume.md and runs the deterministic checks again (Art. II.5, F21). */
export async function saveResume(id: string, yaml: string): Promise<ActionResult> {
  const result = await resumeReview.saveResume(await selected(), id, yaml);
  if (result.ok) revalidatePath(`/applications/${id}`);
  return result;
}
