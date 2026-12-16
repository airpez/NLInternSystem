import { describe, expect, it } from "vitest";

import { shouldKeepSystemScore } from "@/lib/system-score";

describe("system score", () => {
  it("keeps a score only when the AI suggested at least one factor", () => {
    expect(shouldKeepSystemScore({ aiAvailable: true, suggestedFactors: 2 })).toBe(true);
    expect(shouldKeepSystemScore({ aiAvailable: true, suggestedFactors: 0 })).toBe(false);
    expect(shouldKeepSystemScore({ aiAvailable: false, suggestedFactors: 3 })).toBe(false);
  });
});
