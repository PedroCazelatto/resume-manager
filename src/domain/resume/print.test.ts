import { describe, expect, it } from "vitest";
import type { Verification } from "../verification/schema";
import { printBlockers } from "./print";

const REVIEWED: Verification = {
  checked_at: "2026-11-10T16:00:00Z",
  review: { reviewed_at: "2026-11-10T16:05:00Z", model: "fake-model", current: true },
  failures: [],
};
const failure = (dismissed: boolean) => ({ check: "review" as const, where: "summary", claim: "x", problem: "y", dismissed });

describe("printBlockers (Art. VI.7)", () => {
  it("has nothing once the review is current and every failure dismissed, pending implied skills or not (F63)", () => {
    expect(printBlockers({ ...REVIEWED, failures: [failure(true)] })).toEqual([]);
  });

  it("names open failures and an outdated or missing review", () => {
    expect(printBlockers({ ...REVIEWED, review: { ...REVIEWED.review!, current: false }, failures: [failure(false), failure(true)] })).toEqual([
      "1 failed check is fixed or dismissed",
      "the model review has run on the current content",
    ]);
    expect(printBlockers({ ...REVIEWED, failures: [failure(false), failure(false)] })).toEqual(["2 failed checks are fixed or dismissed"]);
    expect(printBlockers(null)).toEqual(["the model review has run on the current content"]);
  });
});
