import { describe, expect, it } from "vitest";

import { compareListScore, listScoreView } from "@/lib/list-score";
import { jeremyRubric } from "@/lib/rubric";
import { type FactorScore } from "@/lib/rubric-score";

function factor(key: string, points: number | null, source: "ai" | "reviewer" | "missing", levelId = "x"): FactorScore {
  const choice = points == null ? null : { points, label: key, levelId, evidence: "" };
  return {
    key,
    name: key,
    style: "pick_one",
    maxPoints: Math.max(0, points ?? 0),
    why: "",
    auto: null,
    ai: source === "ai" ? choice : null,
    reviewer: source === "reviewer" ? choice : null,
    applied: choice,
    manual: choice == null,
  };
}

describe("list score", () => {
  it("shows a clamped number when an AI suggestion is not accepted", () => {
    const view = listScoreView(
      { factors: [factor("hands_on", 30, "ai", "both"), factor("tech_stack", null, "missing")] },
      jeremyRubric().rules,
    );
    expect(view).toMatchObject({ kind: "scored", text: "30 · Pass", sortTotal: 30, aiSuggested: true, missing: 1 });
  });

  it("says needs scoring only when there is no snapshot", () => {
    expect(listScoreView(null, null)).toEqual({
      kind: "needs_scoring",
      text: "Needs scoring",
      sortTotal: null,
      aiSuggested: false,
      missing: 0,
    });
  });

  it("sorts scored applicants first and highest totals first", () => {
    const totals = [null, 65, 90, null, 80];
    const ordered = [...totals].sort((a, b) => compareListScore(a, b, true));
    expect(ordered).toEqual([90, 80, 65, null, null]);
  });
});
