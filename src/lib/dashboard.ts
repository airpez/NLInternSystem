import { isInProcess } from "@/lib/in-process";

/** Used when a position has no notify_threshold, or that column is not in the database yet. */
export const DEFAULT_HIGH_SCORE = 80;

export function highScoreThreshold(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 100) return DEFAULT_HIGH_SCORE;
  return value;
}

export function isHighScore(total: number | null, threshold: number | null | undefined) {
  if (total == null) return false;
  return total >= highScoreThreshold(threshold);
}

export function isNewThisWeek(createdAt: Date, now = new Date()) {
  const created = nyDate(createdAt);
  const today = nyDate(now);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(now);
  const index = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
  const daysSinceMonday = index <= 0 ? 6 : index - 1;
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  return created >= start.toISOString().slice(0, 10) && created <= today;
}

function nyDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(date);
}

export function dashboardCounts(
  rows: { stageKey: string; scoreKind: string; meetsHighScore: boolean; createdAt: string }[],
  now = new Date(),
) {
  return {
    total: rows.length,
    high: rows.filter((row) => row.meetsHighScore).length,
    inProcess: rows.filter((row) => isInProcess(row)).length,
    needsScoring: rows.filter((row) => row.scoreKind === "needs_scoring").length,
    newThisWeek: rows.filter((row) => isNewThisWeek(new Date(row.createdAt), now)).length,
  };
}
