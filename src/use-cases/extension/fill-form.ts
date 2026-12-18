import { fillFormReplySchema, planForm, type FormPlan } from "../../domain/page/fill";
import type { PageField } from "../../domain/page/schemas";
import type { Profile } from "../../domain/profile/profile";
import { profileFilesForModel } from "../../domain/profile/rejected";
import { checkFormAnswer } from "../../domain/verification/checks";
import type { LlmClient } from "../../ports/llm-client";
import { generateWithWarning } from "../pipeline/llm";
import { buildFillFormPrompt, FILL_FORM_SYSTEM } from "../prompts/fill-form";

/**
 * Answers an application form's fields from the whole profile (F77, Art. II.8): the model is
 * asked about the fields that are still empty, and the code decides what goes into the page.
 * Rejected skills are left out of the profile it sees (Art. II.3). Throws the model's error.
 */
export async function fillForm(llm: LlmClient, profile: Profile, fields: readonly PageField[], onWarning?: (message: string) => void): Promise<FormPlan> {
  const asked = fields.filter((field) => !field.filled);
  const noCheck = () => [];
  if (asked.length === 0) return planForm(fields, [], noCheck);
  const files = profileFilesForModel(profile);
  const paths = files.map((file) => file.file) as [string, ...string[]];
  const reply = await generateWithWarning(
    llm,
    { system: FILL_FORM_SYSTEM, prompt: buildFillFormPrompt(files, asked), schema: fillFormReplySchema(paths), temperature: 0.1 },
    onWarning,
  );
  return planForm(fields, reply.answers, (answer, field) => checkFormAnswer(profile, answer, field.inputType));
}
