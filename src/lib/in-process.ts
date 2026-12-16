export const TERMINAL_STAGE_KEYS = ["hired", "declined", "rejected", "withdrawn"] as const;

export const IN_PROCESS_STAGE_KEYS = ["screening", "task_sent", "interview", "offer"] as const;

export const IN_PROCESS_STAGE_OPTIONS = ["Screening", "Communication sent", "Interview", "Offer"] as const;

export function inProcessStageLabel(stageKey: string, fallback = stageKey) {
  if (stageKey === "screening") return "Screening";
  if (stageKey === "task_sent") return "Communication sent";
  if (stageKey === "interview") return "Interview";
  if (stageKey === "offer") return "Offer";
  return fallback;
}

const DEFAULT_NEXT_STEPS: Record<string, string> = {
  new: "Screen application",
  screening: "Send practical task",
  task_sent: "Review task, schedule interview",
  interview: "Make decision",
  offer: "Await response",
  on_hold: "Decide: resume or close",
};

export function defaultNextStep(stageKey: string) {
  return DEFAULT_NEXT_STEPS[stageKey] ?? null;
}

export function displayNextStep(stageKey: string, override: string | null) {
  const custom = override?.trim();
  return custom || defaultNextStep(stageKey) || "—";
}

export function isInProcess(row: { stageKey: string }) {
  return (IN_PROCESS_STAGE_KEYS as readonly string[]).includes(row.stageKey);
}

export function todayInNewYork(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
}

export function isOverdue(due: string | null, today = todayInNewYork()) {
  return Boolean(due && due < today);
}

export function sortInProcess<T extends { nextStepDue: string | null; daysInStage: number }>(rows: T[]) {
  return [...rows].sort((a, b) => {
    if (a.nextStepDue && b.nextStepDue && a.nextStepDue !== b.nextStepDue) return a.nextStepDue < b.nextStepDue ? -1 : 1;
    if (a.nextStepDue && !b.nextStepDue) return -1;
    if (!a.nextStepDue && b.nextStepDue) return 1;
    return b.daysInStage - a.daysInStage;
  });
}
