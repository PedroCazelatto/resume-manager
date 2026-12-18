import { z } from "zod";
import type { FieldKind, PageField } from "./schemas";

// Filling an application form from the profile (F77, constitution Art. II.8). The model answers
// each field it was asked; the code decides what goes into the page: an answer that doesn't fit
// its field is never filled, a field that already holds a value is left alone, and a custom
// drop-down is only listed for the user to pick by hand.

/** "profile": stated in the profile; "written": a free-text answer written from it; "none": the profile doesn't say. */
export const ANSWER_KINDS = ["profile", "written", "none"] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];

/** The model's reply; `sources` may only name the profile's files. */
export function fillFormReplySchema(profileFiles: [string, ...string[]]) {
  return z.object({
    answers: z.array(
      z.object({
        field: z.number().int(),
        value: z.union([z.string(), z.array(z.string()), z.boolean(), z.null()]),
        kind: z.enum(ANSWER_KINDS),
        sources: z.array(z.enum(profileFiles)),
        /** Every employer the answer names, so the code can check it is in the profile (Art. II.5). */
        employers: z.array(z.string()),
        /** Every school, college or university the answer names, for the same check. */
        institutions: z.array(z.string()),
      }),
    ),
  });
}
export type ModelAnswer = z.infer<ReturnType<typeof fillFormReplySchema>>["answers"][number];

/** An answer that goes into the page. */
export interface FillItem {
  field: number;
  kind: FieldKind;
  label: string;
  /** Text for a text field or a choice's text; true or false for a checkbox. */
  value: string | boolean;
  answer: "profile" | "written";
  sources: string[];
  /** What the deterministic checks found: the answer is still filled, and shown in red (Art. II.8). */
  problems: string[];
}

export interface ListedField {
  field: number;
  label: string;
}

/** What happens to each field of the form. */
export interface FormPlan {
  fill: FillItem[];
  /** The profile doesn't answer them: they stay empty (Art. II.6). */
  notInProfile: ListedField[];
  /** The model's answer didn't fit the field, so it isn't filled. */
  notAnswered: (ListedField & { reason: string })[];
  /** Custom drop-downs, for the user to pick by hand, with the profile's answer when it has one. */
  byHand: (ListedField & { value: string | null; sources: string[] })[];
  /** They already held a value. */
  leftAlone: ListedField[];
}

/** The choice a drop-down or radio answer names, as the page writes it, or null. */
export function matchChoice(options: readonly string[], value: string): string | null {
  const wanted = value.trim().toLowerCase();
  return options.find((option) => option.trim().toLowerCase() === wanted) ?? null;
}

type Checked = { value: string | boolean } | { reason: string };

/** The answer's value for its field, or why it doesn't fit. */
function fit(field: PageField, value: ModelAnswer["value"]): Checked {
  if (field.kind === "checkbox") return typeof value === "boolean" ? { value } : { reason: "The answer isn't yes or no." };
  if (typeof value !== "string") return { reason: "The answer isn't text." };
  if (field.kind === "select" || field.kind === "radio") {
    const choice = matchChoice(field.options ?? [], value);
    return choice === null ? { reason: "The answer isn't one of the field's choices." } : { value: choice };
  }
  return { value: value.trim() };
}

const empty = (value: ModelAnswer["value"]) =>
  value === null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);

/**
 * Decides what happens to each field, in the form's order. `check` runs the deterministic checks
 * on an answer that is filled or listed with its value.
 */
export function planForm(fields: readonly PageField[], answers: readonly ModelAnswer[], check: (answer: ModelAnswer, field: PageField) => string[]): FormPlan {
  const plan: FormPlan = { fill: [], notInProfile: [], notAnswered: [], byHand: [], leftAlone: [] };
  const byField = new Map<number, ModelAnswer>();
  for (const answer of answers) if (!byField.has(answer.field)) byField.set(answer.field, answer);

  for (const field of fields) {
    const listed = { field: field.id, label: field.label };
    if (field.filled) {
      plan.leftAlone.push(listed);
      continue;
    }
    const answer = byField.get(field.id);
    const unanswered = !answer || answer.kind === "none" || empty(answer.value);
    if (field.kind === "custom-select") {
      const value = !unanswered && typeof answer.value === "string" ? answer.value.trim() : null;
      plan.byHand.push({ ...listed, value, sources: value === null ? [] : answer!.sources });
      continue;
    }
    if (unanswered) {
      plan.notInProfile.push(listed);
      continue;
    }
    // Every answer traces back to the profile (Art. II.4).
    if (answer.sources.length === 0) {
      plan.notAnswered.push({ ...listed, reason: "The answer names no profile file." });
      continue;
    }
    const fitted = fit(field, answer.value);
    if ("reason" in fitted) {
      plan.notAnswered.push({ ...listed, reason: fitted.reason });
      continue;
    }
    plan.fill.push({
      field: field.id,
      kind: field.kind,
      label: field.label,
      value: fitted.value,
      answer: answer.kind === "written" ? "written" : "profile",
      sources: answer.sources,
      problems: check(answer, field),
    });
  }
  return plan;
}
