"use server";

import { revalidatePath } from "next/cache";
import { impliedSkills } from "@/composition/runs";
import { profileRepository } from "@/composition/profiles";
import { readSelectedProfile } from "./profiles";
import type { Outcome } from "@/use-cases/outcome";

// The home page's "Implied skills" card (F63): each action reads the selected profile from its
// cookie, calls the use case (src/use-cases/profile/implied-skills.ts), and refreshes the page.
// Only the selected profile is touched (Art. III.7).

/** Nothing, once done, or why it wasn't. */
export type SkillActionResult = { ok: true } | { ok: false; error: string };

async function run(action: (slug: string) => Promise<Outcome<unknown>> | Outcome<unknown>): Promise<SkillActionResult> {
  const slug = await readSelectedProfile((await profileRepository().listProfiles()).slugs);
  if (!slug) return { ok: false, error: "Choose a profile first." };
  const outcome = await action(slug);
  revalidatePath("/");
  return outcome.ok ? { ok: true } : { ok: false, error: outcome.error };
}

/** Approves an implied skill in every resume where it waits, and writes it into skills.md in the background. */
export async function approveSkill(skill: string): Promise<SkillActionResult> {
  return run((slug) => impliedSkills.approve(slug, skill));
}

/** Rejects an implied skill in every resume where it waits, and adds it to skills.md's `rejected` list. */
export async function rejectSkill(skill: string): Promise<SkillActionResult> {
  return run((slug) => impliedSkills.reject(slug, skill));
}

/** Writes a skill into skills.md again, after its run failed. */
export async function retrySkill(runId: string): Promise<SkillActionResult> {
  return run((slug) => impliedSkills.retry(slug, runId));
}
