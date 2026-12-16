import { displayScore, type FactorScore } from "@/lib/rubric-score";
import type { RubricRules } from "@/lib/rubric";

/** How a score snapshot reads in a list. It never changes a stage. */

export type ListScoreKind = "scored" | "needs_scoring";

export type ListScoreView = {
  kind: ListScoreKind;
  text: string;
  /** Null sorts after every numeric score. */
  sortTotal: number | null;
  aiSuggested: boolean;
  missing: number;
};

export function listScoreView(
  snapshot: { factors?: FactorScore[] } | null,
  rules: RubricRules | null,
): ListScoreView {
  if (!snapshot) {
    return { kind: "needs_scoring", text: "Needs scoring", sortTotal: null, aiSuggested: false, missing: 0 };
  }
  const shown = displayScore(snapshot.factors ?? [], rules ?? { cutoffs: [], flags: [], tiers: [{ label: "Pass", min: 0 }], notEligibleTier: "Not eligible", notEligibleCutoffs: [], tieBreak: [], switches: [] });
  return {
    kind: "scored",
    text: `${shown.total} · ${shown.tier}`,
    sortTotal: shown.total,
    aiSuggested: shown.aiSuggested,
    missing: shown.missing,
  };
}

export function scoreButtonReason(aiConfigured: boolean, hasRubric: boolean, aiReason: string) {
  if (!hasRubric && !aiConfigured) return "This position has no scoring rubric. The XAI API key is not set.";
  if (!hasRubric) return "This position has no scoring rubric.";
  if (!aiConfigured) return aiReason || "The XAI API key is not set.";
  return "";
}

/** Scored rows first. Null totals stay at the bottom. */
export function compareListScore(a: number | null, b: number | null, highestFirst: boolean) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return highestFirst ? b - a : a - b;
}
