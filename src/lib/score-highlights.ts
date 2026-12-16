import type { FactorScore } from "@/lib/rubric-score";

export type HighlightLine = {
  name: string;
  points: number;
  max: number;
  line: string;
};

export function scoreHighlights(factors: FactorScore[]): {
  strengths: HighlightLine[];
  biggest: (HighlightLine & { gap: number }) | null;
  otherGaps: (HighlightLine & { gap: number })[];
} {
  const lines = factors.map((factor) => {
    const choice = factor.reviewer ?? factor.ai ?? factor.applied;
    const points = choice?.points ?? 0;
    const line = choice?.reason || choice?.evidence || factor.why || choice?.label || "";
    return { name: factor.name, points, max: factor.maxPoints, line: line.replace(/\s+/g, " ").trim() };
  });
  const strengths = lines
    .filter((line) => line.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 3);
  const gaps = lines
    .map((line) => ({ ...line, gap: Math.max(0, line.max - line.points) }))
    .filter((line) => line.gap > 0)
    .sort((a, b) => b.gap - a.gap);
  return { strengths, biggest: gaps[0] ?? null, otherGaps: gaps.slice(1, 3) };
}
