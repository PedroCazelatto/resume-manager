import { describe, expect, it } from "vitest";
import { resumeStatus, verificationSchema, type Failure, type Verification } from "./schema";

const failure: Failure = {
  check: "review",
  where: "experience[0].bullets[0]",
  claim: "Led a team of 12.",
  problem: "The file doesn't state a team size.",
  dismissed: false,
};

function verification(overrides: Partial<Verification> = {}): Verification {
  return {
    checked_at: "2026-11-10T10:06:00.000Z",
    review: { reviewed_at: "2026-11-10T10:09:00.000Z", model: "fake-model", current: true },
    failures: [],
    ...overrides,
  };
}

describe("verificationSchema", () => {
  it("accepts a verification with and without a model review", () => {
    expect(verificationSchema.safeParse(verification({ failures: [failure] })).success).toBe(true);
    expect(verificationSchema.safeParse(verification({ review: undefined })).success).toBe(true);
  });

  it("accepts a review's dropped count and a finding's quote, and older files without them (F67)", () => {
    const review = { reviewed_at: "2026-11-10T10:09:00.000Z", model: "fake-model", current: true, dropped: 3 };

    expect(verificationSchema.safeParse(verification({ review, failures: [{ ...failure, quote: "a team of 12" }] })).success).toBe(true);
    expect(verificationSchema.safeParse(verification({ failures: [failure] })).success).toBe(true);
  });

  it("rejects a dropped count that isn't a whole number of at least 1, and an empty quote", () => {
    const review = (dropped: number) => ({ reviewed_at: "2026-11-10T10:09:00.000Z", model: "fake-model", current: true, dropped });

    expect(verificationSchema.safeParse(verification({ review: review(0) })).success).toBe(false);
    expect(verificationSchema.safeParse(verification({ review: review(1.5) })).success).toBe(false);
    expect(verificationSchema.safeParse(verification({ failures: [{ ...failure, quote: "" }] })).success).toBe(false);
  });

  it("accepts the model's fixes, with or without the text after, and older files without them (F68)", () => {
    const fix = { where: "summary", problem: "Claims a start year.", before: "Backend developer since 2019.", fixed_at: "2026-11-10T10:10:00.000Z", model: "fake-model" };

    expect(verificationSchema.safeParse(verification({ fixes: [fix, { ...fix, after: "Backend developer." }] })).success).toBe(true);
    expect(verificationSchema.safeParse(verification()).success).toBe(true);
    expect(verificationSchema.safeParse(verification({ fixes: [{ ...fix, before: "" }] })).success).toBe(false);
  });

  it("rejects an unknown check", () => {
    const bad = verification({ failures: [{ ...failure, check: "guess" as Failure["check"] }] });

    expect(verificationSchema.safeParse(bad).success).toBe(false);
  });
});

describe("resumeStatus", () => {
  it("is ready when the review is current and nothing failed, whatever its implied skills (F63)", () => {
    expect(resumeStatus(verification())).toBe("ready");
  });

  it("is a draft while there is no verification or no current model review", () => {
    expect(resumeStatus(null)).toBe("draft");
    expect(resumeStatus(verification({ review: undefined }))).toBe("draft");
    expect(resumeStatus(verification({ review: { reviewed_at: "2026-11-10T10:09:00.000Z", model: "fake-model", current: false } }))).toBe("draft");
  });

  it("is a draft while a failure is not dismissed", () => {
    expect(resumeStatus(verification({ failures: [failure] }))).toBe("draft");
    expect(resumeStatus(verification({ failures: [{ ...failure, dismissed: true }] }))).toBe("ready");
  });
});
