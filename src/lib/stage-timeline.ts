export const STAGE_LABELS: Record<string, string> = {
  new: "New",
  screening: "Screening",
  task_sent: "Communication sent",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  declined: "Declined",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  on_hold: "On hold",
};

const MAIN = ["new", "screening", "task_sent", "interview"] as const;

export type TimelineStatus = "complete" | "current" | "future" | "dim";

export type TimelineDot = {
  key: string;
  label: string;
  status: TimelineStatus;
  date: string | null;
  paused: boolean;
};

export type StageTimeline = {
  onHold: boolean;
  steps: TimelineDot[];
  branches: {
    key: "offer" | "rejected" | "withdrawn";
    label: string;
    status: TimelineStatus;
    date: string | null;
    paused: boolean;
    next: TimelineDot[];
  }[];
  text: string;
};

export type StageHistoryEntry = {
  type: string;
  body: string;
  createdAt: string;
  metadata?: { fromStage?: string; toStage?: string } | null;
};

export function buildStageTimeline(input: { stageKey: string; history: StageHistoryEntry[] }): StageTimeline {
  const dates = latestStageDates(input.history);
  const onHold = input.stageKey === "on_hold";
  const anchor = onHold ? holdAnchor(input.history) : input.stageKey;
  const branch = branchOf(anchor);
  const mainIndex = MAIN.indexOf(anchor as (typeof MAIN)[number]);

  const steps = MAIN.map((key, index) => {
    let status: TimelineStatus = "future";
    if (branch !== "none") status = "complete";
    else if (mainIndex >= 0 && index < mainIndex) status = "complete";
    else if (index === mainIndex) status = "current";
    return dot(key, status, dates[key] ?? null, onHold && key === anchor);
  });

  const offerChosen = branch === "offer";
  const branches: StageTimeline["branches"] = [
    {
      ...dot("offer", offerStatus(anchor, branch), dates.offer ?? null, onHold && anchor === "offer"),
      key: "offer",
      next: [
        dot("hired", followStatus(anchor, "hired", offerChosen), dates.hired ?? null, onHold && anchor === "hired"),
        dot("declined", followStatus(anchor, "declined", offerChosen), dates.declined ?? null, onHold && anchor === "declined"),
      ],
    },
    {
      ...dot("rejected", terminalStatus(anchor, "rejected", branch), dates.rejected ?? null, onHold && anchor === "rejected"),
      key: "rejected",
      next: [],
    },
    {
      ...dot("withdrawn", terminalStatus(anchor, "withdrawn", branch), dates.withdrawn ?? null, onHold && anchor === "withdrawn"),
      key: "withdrawn",
      next: [],
    },
  ];

  const lines = [
    ...steps.map(describe),
    ...branches.flatMap((item) => [describe(item), ...item.next.map(describe)]),
  ];
  if (onHold) lines.push("On hold");

  return { onHold, steps, branches, text: lines.join(". ") };
}

function dot(key: string, status: TimelineStatus, date: string | null, paused: boolean): TimelineDot {
  return { key, label: STAGE_LABELS[key] ?? key, status: paused ? "current" : status, date, paused };
}

function branchOf(stageKey: string) {
  if (stageKey === "offer" || stageKey === "hired" || stageKey === "declined") return "offer";
  if (stageKey === "rejected") return "rejected";
  if (stageKey === "withdrawn") return "withdrawn";
  return "none";
}

function offerStatus(anchor: string, branch: string): TimelineStatus {
  if (anchor === "offer") return "current";
  if (anchor === "hired" || anchor === "declined") return "complete";
  if (branch === "none") return "future";
  return "dim";
}

function followStatus(anchor: string, key: "hired" | "declined", offerChosen: boolean): TimelineStatus {
  if (anchor === key) return "current";
  if (!offerChosen) return "future";
  if (anchor === "offer") return "future";
  return "dim";
}

function terminalStatus(anchor: string, key: "rejected" | "withdrawn", branch: string): TimelineStatus {
  if (anchor === key) return "current";
  if (branch === "none") return "future";
  return "dim";
}

function latestStageDates(history: StageHistoryEntry[]) {
  const dates: Record<string, string> = {};
  const ordered = [...history]
    .filter((entry) => entry.type === "stage_change")
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  for (const entry of ordered) {
    const key = toStageKey(entry);
    if (key) dates[key] = entry.createdAt;
  }
  return dates;
}

function holdAnchor(history: StageHistoryEntry[]) {
  const ordered = [...history]
    .filter((entry) => entry.type === "stage_change")
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  let anchor = "new";
  for (const entry of ordered) {
    const to = toStageKey(entry);
    const from = fromStageKey(entry);
    if (to && to !== "on_hold") anchor = to;
    else if (to === "on_hold" && from && from !== "on_hold") anchor = from;
  }
  return anchor;
}

function toStageKey(entry: StageHistoryEntry) {
  if (entry.metadata?.toStage && STAGE_LABELS[entry.metadata.toStage]) return entry.metadata.toStage;
  return keyFromLabel(entry.body.match(/ to (.+)\.$/)?.[1]);
}

function fromStageKey(entry: StageHistoryEntry) {
  if (entry.metadata?.fromStage && STAGE_LABELS[entry.metadata.fromStage]) return entry.metadata.fromStage;
  return keyFromLabel(entry.body.match(/from (.+) to /)?.[1]);
}

function keyFromLabel(label: string | undefined) {
  if (!label) return null;
  const found = Object.entries(STAGE_LABELS).find(([, value]) => value === label);
  return found?.[0] ?? null;
}

function describe(dot: TimelineDot) {
  const when = dot.date ? ` on ${dot.date.slice(0, 10)}` : "";
  const paused = dot.paused ? ", on hold" : "";
  return `${dot.label}: ${dot.status}${when}${paused}`;
}
