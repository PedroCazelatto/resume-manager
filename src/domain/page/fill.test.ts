import { describe, expect, it } from "vitest";
import { fillFormReplySchema, matchChoice, planForm, type ModelAnswer } from "./fill";
import type { PageField } from "./schemas";

const field = (id: number, kind: PageField["kind"], extra: Partial<PageField> = {}): PageField => ({ id, kind, label: `Field ${id}`, required: false, filled: false, ...extra });
const answer = (field: number, value: ModelAnswer["value"], extra: Partial<ModelAnswer> = {}): ModelAnswer => ({
  field,
  value,
  kind: "profile",
  sources: ["personal.md"],
  employers: [],
  institutions: [],
  ...extra,
});
const noProblems = () => [];

describe("planForm (F77)", () => {
  it("fills text fields, choices and checkboxes from fitting answers, with their sources and kind", () => {
    const plan = planForm(
      [field(0, "text", { inputType: "email" }), field(1, "select", { options: ["Ireland", "Brazil"] }), field(2, "radio", { options: ["Yes", "No"] }), field(3, "checkbox"), field(4, "textarea")],
      [answer(0, " jane@example.com "), answer(1, "ireland"), answer(2, "No"), answer(3, true), answer(4, "I built …", { kind: "written", sources: ["summary.md"] })],
      noProblems,
    );

    expect(plan.fill).toEqual([
      { field: 0, kind: "text", label: "Field 0", value: "jane@example.com", answer: "profile", sources: ["personal.md"], problems: [] },
      { field: 1, kind: "select", label: "Field 1", value: "Ireland", answer: "profile", sources: ["personal.md"], problems: [] },
      { field: 2, kind: "radio", label: "Field 2", value: "No", answer: "profile", sources: ["personal.md"], problems: [] },
      { field: 3, kind: "checkbox", label: "Field 3", value: true, answer: "profile", sources: ["personal.md"], problems: [] },
      { field: 4, kind: "textarea", label: "Field 4", value: "I built …", answer: "written", sources: ["summary.md"], problems: [] },
    ]);
    expect(plan.notInProfile).toEqual([]);
    expect(plan.notAnswered).toEqual([]);
  });

  it("never changes a field that already holds a value, whatever the model answered", () => {
    const plan = planForm([field(0, "text", { filled: true })], [answer(0, "Jane")], noProblems);
    expect(plan.fill).toEqual([]);
    expect(plan.leftAlone).toEqual([{ field: 0, label: "Field 0" }]);
  });

  it("leaves a field empty when the profile doesn't answer it, or the model skipped it (Art. II.6)", () => {
    const plan = planForm(
      [field(0, "text"), field(1, "text"), field(2, "text"), field(3, "select", { options: ["A"] })],
      [answer(0, null, { kind: "none", sources: [] }), answer(1, "  "), answer(3, "A", { kind: "none" })],
      noProblems,
    );
    expect(plan.fill).toEqual([]);
    expect(plan.notInProfile.map((listed) => listed.field)).toEqual([0, 1, 2, 3]);
  });

  it("doesn't fill an answer that doesn't fit its field, and says why", () => {
    const plan = planForm(
      [field(0, "select", { options: ["Ireland"] }), field(1, "radio", { options: ["Yes", "No"] }), field(2, "checkbox"), field(3, "text"), field(4, "text")],
      [answer(0, "Portugal"), answer(1, ["Yes"]), answer(2, "yes"), answer(3, true), answer(4, "Jane", { sources: [] })],
      noProblems,
    );
    expect(plan.fill).toEqual([]);
    expect(plan.notAnswered).toEqual([
      { field: 0, label: "Field 0", reason: "The answer isn't one of the field's choices." },
      { field: 1, label: "Field 1", reason: "The answer isn't text." },
      { field: 2, label: "Field 2", reason: "The answer isn't yes or no." },
      { field: 3, label: "Field 3", reason: "The answer isn't text." },
      { field: 4, label: "Field 4", reason: "The answer names no profile file." },
    ]);
  });

  it("ignores answers for fields the form doesn't have, and a second answer for the same field", () => {
    const plan = planForm([field(0, "text")], [answer(7, "Ghost"), answer(0, "Jane"), answer(0, "Other")], noProblems);
    expect(plan.fill.map((item) => item.value)).toEqual(["Jane"]);
  });

  it("lists a custom drop-down with the profile's answer instead of filling it", () => {
    const plan = planForm([field(0, "custom-select"), field(1, "custom-select")], [answer(0, "Ireland"), answer(1, null, { kind: "none", sources: [] })], noProblems);
    expect(plan.fill).toEqual([]);
    expect(plan.byHand).toEqual([
      { field: 0, label: "Field 0", value: "Ireland", sources: ["personal.md"] },
      { field: 1, label: "Field 1", value: null, sources: [] },
    ]);
  });

  it("keeps what the checks found on the answer, which is still filled", () => {
    const plan = planForm([field(0, "text")], [answer(0, "Globex")], () => ["The employer Globex isn't in personal.md."]);
    expect(plan.fill[0].problems).toEqual(["The employer Globex isn't in personal.md."]);
  });
});

describe("matchChoice", () => {
  it("finds the page's own choice, whatever the case and spaces", () => {
    expect(matchChoice(["Yes", "No"], " no ")).toBe("No");
    expect(matchChoice(["Yes", "No"], "Maybe")).toBeNull();
  });
});

describe("fillFormReplySchema", () => {
  it("accepts only the profile's files as sources", () => {
    const schema = fillFormReplySchema(["personal.md"]);
    const reply = { answers: [{ field: 0, value: "Jane", kind: "profile", sources: ["personal.md"], employers: [], institutions: [] }] };
    expect(schema.safeParse(reply).success).toBe(true);
    expect(schema.safeParse({ answers: [{ ...reply.answers[0], sources: ["../secrets.md"] }] }).success).toBe(false);
  });
});
