import { z } from "zod";
import { addSkill, listsSkill, placementFor } from "@/domain/profile/add-skill";
import { parseFrontmatter } from "@/domain/shared/markdown/frontmatter";
import type { LlmClient } from "@/ports/llm-client";
import type { ProfileRepository } from "@/ports/profile-repository";
import { buildSkillHeadingPrompt, SKILL_HEADING_SYSTEM } from "@/use-cases/prompts/skill-heading";

// The skill run's work (F63): an implied skill the user approved is written into the profile's
// skills.md as one bullet, under the heading the model picks (Art. II.3, IV.9). Only the run's
// profile is read and written (Art. III.7), atomically (Art. IV.8).

const replySchema = z.object({ heading: z.string().trim().min(1).max(80).regex(/^[^\r\n]*$/, "must be one line") });

export interface WriteSkillInput {
  llm: LlmClient;
  store: ProfileRepository;
  slug: string;
  skill: string;
  signal?: AbortSignal;
}

/**
 * Writes the skill into skills.md. Nothing is written when the file lists it already, before the
 * model is asked or after. The file is read again once the model has answered, so a change made
 * meanwhile is kept.
 */
export async function writeImpliedSkill({ llm, store, slug, skill, signal }: WriteSkillInput): Promise<void> {
  const before = await skillsSource(store, slug);
  if (listsSkill(before, skill)) return;

  const body = parseFrontmatter(before);
  const { heading } = await llm.generate({
    system: SKILL_HEADING_SYSTEM,
    prompt: buildSkillHeadingPrompt(body.ok ? body.body : before, skill),
    schema: replySchema,
    temperature: 0.1,
    signal,
  });

  const now = await skillsSource(store, slug);
  if (listsSkill(now, skill)) return;
  const next = addSkill(now, placementFor(now, heading), skill);
  // The message names no skill: unexpected errors reach the server console (Art. III.4).
  if (next === null) throw new Error("Couldn't add the skill to skills.md.");
  await store.replaceProfileFile(slug, "skills.md", next);
}

async function skillsSource(store: ProfileRepository, slug: string): Promise<string> {
  const loaded = await store.loadProfile(slug);
  if (!loaded.ok) throw new Error("Fix the profile's problems first.");
  return loaded.profile.skills.source;
}
