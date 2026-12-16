/** How a score snapshot reads in a list. It never changes a stage. */

export type ListScoreKind = "scored" | "needs_scoring" | "needs_review";

export type ListScoreView = {
  kind: ListScoreKind;
  text: string;
  /** Null sorts after every numeric score. */
  sortTotal: number | null;
};

export function listScoreView(
  snapshot: {
    complete?: boolean;
    total?: number | null;
    tier?: string | null;
    factors?: { ai?: unknown; reviewer?: unknown }[];
  } | null,
): ListScoreView {
  if (!snapshot || snapshot.complete == null) {
    return { kind: "needs_scoring", text: "Needs scoring", sortTotal: null };
  }
  const factors = Array.isArray(snapshot.factors) ? snapshot.factors : [];
  const unaccepted = factors.some((factor) => factor.ai && !factor.reviewer);
  if (unaccepted || (!snapshot.complete && factors.some((factor) => factor.ai))) {
    return { kind: "needs_review", text: "AI suggested · review", sortTotal: null };
  }
  if (!snapshot.complete || snapshot.total == null) {
    return { kind: "needs_scoring", text: "Needs scoring", sortTotal: null };
  }
  const tier = snapshot.tier?.trim();
  return {
    kind: "scored",
    text: tier ? `${snapshot.total} · ${tier}` : String(snapshot.total),
    sortTotal: snapshot.total,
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
