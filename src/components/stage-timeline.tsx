import { buildStageTimeline, type StageHistoryEntry, type TimelineDot } from "@/lib/stage-timeline";
import { formatWhen } from "@/lib/utils";

const MAIN_KEYS = ["new", "screening", "task_sent", "interview", "offer", "hired"] as const;
const SIDE_KEYS = ["declined", "rejected", "withdrawn"] as const;

export function StageTimeline({
  stageKey,
  history,
}: {
  stageKey: string;
  history: { type: string; body: string; createdAt: Date | string; metadata?: StageHistoryEntry["metadata"] }[];
}) {
  const timeline = buildStageTimeline({
    stageKey,
    history: history.map((entry) => ({
      type: entry.type,
      body: entry.body,
      createdAt: entry.createdAt instanceof Date ? entry.createdAt.toISOString() : entry.createdAt,
      metadata: entry.metadata,
    })),
  });
  const dots = new Map<string, TimelineDot>();
  for (const step of timeline.steps) dots.set(step.key, step);
  for (const branch of timeline.branches) {
    dots.set(branch.key, { key: branch.key, label: branch.label, status: branch.status, date: branch.date, paused: branch.paused });
    for (const next of branch.next) dots.set(next.key, next);
  }
  const main = MAIN_KEYS.map((key) => dots.get(key)).filter((dot): dot is TimelineDot => Boolean(dot));
  const side = SIDE_KEYS.map((key) => dots.get(key)).filter((dot): dot is TimelineDot => Boolean(dot));

  return (
    <div>
      <div className="flex items-start gap-4">
        <ol className="grid min-w-0 flex-1 grid-cols-6" aria-hidden="true">
          {main.map((dot, index) => (
            <li key={dot.key} className="relative flex min-w-0 flex-col items-center px-1 text-center">
              {index > 0 ? (
                <span
                  className={`absolute top-[7px] right-1/2 left-0 h-0.5 ${dot.status === "complete" || dot.status === "current" ? "bg-[#14343a]" : "bg-[#d9d3c7]"}`}
                />
              ) : null}
              <Dot dot={dot} />
              <p className={`relative z-10 mt-2 text-xs leading-tight ${dot.status === "current" ? "font-semibold" : "font-medium"} ${dot.status === "dim" ? "text-muted" : ""}`}>
                {dot.label}
              </p>
              <p className="text-[11px] text-muted">{dot.date ? formatWhen(dot.date) : dot.paused ? "On hold" : ""}</p>
            </li>
          ))}
        </ol>
        <ul className="mt-0.5 shrink-0 space-y-1 border-l border-[#e3dcd0] pl-3 text-xs text-muted" aria-hidden="true">
          {side.map((dot) => (
            <li key={dot.key} className={dot.status === "current" ? "font-semibold text-foreground" : ""}>
              {dot.label}
            </li>
          ))}
        </ul>
      </div>
      <ol className="sr-only">
        {main.map((dot) => (
          <li key={dot.key}>{line(dot)}</li>
        ))}
        {side.map((dot) => (
          <li key={dot.key}>{line(dot)}</li>
        ))}
        {timeline.onHold ? <li>On hold</li> : null}
      </ol>
    </div>
  );
}

function line(dot: TimelineDot) {
  const when = dot.date ? formatWhen(dot.date) : "no date";
  const paused = dot.paused ? ", paused" : "";
  return `${dot.label}: ${dot.status}, ${when}${paused}`;
}

function Dot({ dot }: { dot: TimelineDot }) {
  const filled = dot.status === "complete" || dot.status === "current" || dot.paused;
  const ring = dot.status === "current" || dot.paused ? "ring-2 ring-[#1f6f78] ring-offset-2" : "";
  const color = dot.paused
    ? "border-warning bg-warning"
    : filled
      ? "border-[#14343a] bg-[#14343a]"
      : "border-[#c8c2b6] bg-white";
  return <span className={`relative z-10 inline-block size-4 rounded-full border-2 ${color} ${ring}`} />;
}
