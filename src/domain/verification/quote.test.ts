import { describe, expect, it } from "vitest";
import { quoteInClaim } from "./quote";

const CLAIM = "Led a team of 8 engineers on the  Payments platform.";

describe("quoteInClaim (F67)", () => {
  it("finds the claim's own words", () => {
    expect(quoteInClaim("team of 8", CLAIM)).toBe(true);
    expect(quoteInClaim(CLAIM, CLAIM)).toBe(true);
  });

  it("ignores case and runs of white space", () => {
    expect(quoteInClaim("THE payments\n  Platform", CLAIM)).toBe(true);
    expect(quoteInClaim("  team of 8  ", CLAIM)).toBe(true);
  });

  it("compares after Unicode NFKC normalisation", () => {
    // "ﬁ" (a ligature) and a full-width "８" become "fi" and "8".
    expect(quoteInClaim("Certiﬁed", "Certified Kubernetes Administrator")).toBe(true);
    expect(quoteInClaim("team of ８", CLAIM)).toBe(true);
  });

  it("rejects words the claim doesn't have, and an empty quote", () => {
    expect(quoteInClaim("team of 10", CLAIM)).toBe(false);
    expect(quoteInClaim("Kubernetes", CLAIM)).toBe(false);
    expect(quoteInClaim("", CLAIM)).toBe(false);
    expect(quoteInClaim(" \n ", CLAIM)).toBe(false);
  });
});
