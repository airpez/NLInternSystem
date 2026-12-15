import { buildStageTimeline, type StageHistoryEntry, type TimelineDot } from "@/lib/stage-timeline";
import { formatWhen } from "@/lib/utils";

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

  return (
    <div className="space-y-3">
      <div className="flex gap-3 overflow-x-auto pb-1" aria-hidden="true">
        {timeline.steps.map((step, index) => (
          <div key={step.key} className="flex items-start gap-3">
            <DotView dot={step} />
            {index < timeline.steps.length - 1 ? <span className="mt-2 h-px w-6 bg-border" /> : null}
          </div>
        ))}
        <div className="flex gap-4 border-l border-border pl-3">
          {timeline.branches.map((branch) => (
            <div key={branch.key} className="space-y-2">
              <DotView dot={branch} />
              {branch.next.length ? (
                <div className="space-y-2 border-l border-border pl-3">
                  {branch.next.map((step) => (
                    <DotView key={step.key} dot={step} />
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      <ol className="space-y-1 text-sm text-muted">
        {timeline.steps.map((step) => (
          <li key={step.key}>{line(step)}</li>
        ))}
        {timeline.branches.map((branch) => (
          <li key={branch.key}>
            {line(branch)}
            {branch.next.length ? (
              <ol className="mt-1 ml-4 space-y-1">
                {branch.next.map((step) => (
                  <li key={step.key}>{line(step)}</li>
                ))}
              </ol>
            ) : null}
          </li>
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

function DotView({ dot }: { dot: TimelineDot }) {
  const filled = dot.status === "complete" || dot.status === "current";
  const color = dot.paused
    ? "border-warning bg-warning"
    : dot.status === "current"
      ? "border-[#1f6f78] bg-[#1f6f78]"
      : dot.status === "complete"
        ? "border-[#14343a] bg-[#14343a]"
        : "border-[#c8c2b6] bg-white";
  return (
    <div className={`w-16 shrink-0 ${dot.status === "dim" ? "opacity-40" : ""}`} title={dot.paused ? "On hold" : undefined}>
      <div className="flex items-center gap-1">
        <span className={`inline-block h-4 w-4 rounded-full border-2 ${color} ${filled ? "" : "bg-white"}`} />
      </div>
      <p className="mt-1 text-xs leading-tight font-medium">{dot.label}</p>
      <p className="text-[11px] text-muted">{dot.date ? formatWhen(dot.date) : "—"}</p>
      {dot.paused ? <p className="text-[11px] text-warning">On hold</p> : null}
    </div>
  );
}
