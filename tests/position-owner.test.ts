import { describe, expect, it } from "vitest";

import { parseNotifyThreshold } from "@/lib/position-owner";
import { highScoreThreshold, isHighScore } from "@/lib/dashboard";

describe("position alert threshold", () => {
  it("accepts a blank or a whole number from 1 to 100", () => {
    expect(parseNotifyThreshold("")).toEqual({ ok: true, value: null });
    expect(parseNotifyThreshold("   ")).toEqual({ ok: true, value: null });
    expect(parseNotifyThreshold("80")).toEqual({ ok: true, value: 80 });
    expect(parseNotifyThreshold(" 70 ")).toEqual({ ok: true, value: 70 });
    expect(parseNotifyThreshold("0").ok).toBe(false);
    expect(parseNotifyThreshold("101").ok).toBe(false);
    expect(parseNotifyThreshold("80.5").ok).toBe(false);
    expect(parseNotifyThreshold("no").ok).toBe(false);
  });

  it("lets the dashboard use the position threshold and fall back to 80", () => {
    expect(isHighScore(90, 90)).toBe(true);
    expect(isHighScore(89, 90)).toBe(false);
    expect(highScoreThreshold(null)).toBe(80);
    expect(isHighScore(80, null)).toBe(true);
    expect(isHighScore(79, undefined)).toBe(false);
  });
});
