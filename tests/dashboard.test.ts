import { describe, expect, it } from "vitest";

import { dashboardCounts, highScoreThreshold, isHighScore, isNewThisWeek } from "@/lib/dashboard";

describe("dashboard", () => {
  it("uses 80 when a position has no threshold", () => {
    expect(highScoreThreshold(null)).toBe(80);
    expect(highScoreThreshold(undefined)).toBe(80);
    expect(highScoreThreshold(0)).toBe(80);
    expect(highScoreThreshold(90)).toBe(90);
    expect(isHighScore(80, null)).toBe(true);
    expect(isHighScore(79, null)).toBe(false);
    expect(isHighScore(90, 91)).toBe(false);
    expect(isHighScore(null, 80)).toBe(false);
  });

  it("counts applications created since Monday in New York", () => {
    const wednesday = new Date("2026-12-16T18:00:00Z");
    expect(isNewThisWeek(new Date("2026-12-14T15:00:00Z"), wednesday)).toBe(true);
    expect(isNewThisWeek(new Date("2026-12-13T15:00:00Z"), wednesday)).toBe(false);
  });

  it("counts every application, including withdrawn, in the total", () => {
    const counts = dashboardCounts(
      [
        { stageKey: "withdrawn", scoreKind: "needs_scoring", meetsHighScore: false, createdAt: "2026-12-16T12:00:00Z" },
        { stageKey: "screening", scoreKind: "scored", meetsHighScore: true, createdAt: "2026-12-01T12:00:00Z" },
        { stageKey: "new", scoreKind: "needs_scoring", meetsHighScore: false, createdAt: "2026-12-16T12:00:00Z" },
      ],
      new Date("2026-12-16T18:00:00Z"),
    );
    expect(counts.total).toBe(3);
    expect(counts.high).toBe(1);
    expect(counts.inProcess).toBe(1);
    expect(counts.needsScoring).toBe(2);
    expect(counts.newThisWeek).toBe(2);
  });
});
