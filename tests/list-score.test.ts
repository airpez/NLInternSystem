import { describe, expect, it } from "vitest";

import { compareListScore, listScoreView } from "@/lib/list-score";

describe("list score", () => {
  it("shows the total and tier when every factor is settled", () => {
    expect(
      listScoreView({
        complete: true,
        total: 85,
        tier: "Interview",
        factors: [{ ai: { points: 30 }, reviewer: { points: 30 } }],
      }),
    ).toEqual({ kind: "scored", text: "85 · Interview", sortTotal: 85 });
  });

  it("asks for review when an AI suggestion has not been accepted", () => {
    expect(
      listScoreView({
        complete: true,
        total: 85,
        tier: "Interview",
        factors: [{ ai: { points: 15 }, reviewer: null }],
      }).kind,
    ).toBe("needs_review");
  });

  it("says needs scoring when nothing has been scored", () => {
    expect(listScoreView(null)).toEqual({ kind: "needs_scoring", text: "Needs scoring", sortTotal: null });
    expect(listScoreView({ complete: false, total: null, tier: null, factors: [] }).text).toBe("Needs scoring");
  });

  it("sorts scored applicants first and highest totals first", () => {
    const totals = [null, 65, 90, null, 80];
    const ordered = [...totals].sort((a, b) => compareListScore(a, b, true));
    expect(ordered).toEqual([90, 80, 65, null, null]);
  });
});