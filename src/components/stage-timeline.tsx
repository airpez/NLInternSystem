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
  const offer = timeline.branches.find((branch) => branch.key === "offer");
  const rejected = timeline.branches.find((branch) => branch.key === "rejected");
  const withdrawn = timeline.branches.find((branch) => branch.key === "withdrawn");

  return (
    <div>
      <div className="flex w-max items-start py-1" aria-hidden="true">
          {timeline.steps.map((step, index) => (
            <Step key={step.key} dot={step} first={index === 0} />
          ))}
          {offer ? (
            <>
              <Connector reached={offer.status === "complete" || offer.status === "current"} />
              <Step dot={offer} first />
              <Fork hired={offer.next.find((step) => step.key === "hired")} declined={offer.next.find((step) => step.key === "declined")} />
            </>
          ) : null}
          <div className="ml-3 flex items-start gap-1 border-l border-dashed border-[#c4b8ae] pl-3">
            {rejected ? <OffPath dot={rejected} /> : null}
            {withdrawn ? <OffPath dot={withdrawn} /> : null}
          </div>
        </div>
      <ol className="sr-only">
        {timeline.steps.map((step) => (
          <li key={step.key}>{line(step)}</li>
        ))}
        {timeline.branches.map((branch) => (
          <li key={branch.key}>
            {line(branch)}
            {branch.next.length ? (
              <ol>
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

function Step({ dot, first }: { dot: TimelineDot; first?: boolean }) {
  return (
    <div className="flex items-start">
      {first ? null : <Connector reached={dot.status === "complete" || dot.status === "current"} />}
      <DotColumn dot={dot} />
    </div>
  );
}

function Connector({ reached }: { reached: boolean }) {
  return <span className={`mt-[7px] h-0.5 w-5 shrink-0 ${reached ? "bg-[#14343a]" : "bg-[#d9d3c7]"}`} />;
}

function Fork({ hired, declined }: { hired?: TimelineDot; declined?: TimelineDot }) {
  return (
    <div className="flex items-stretch">
      <span className="mt-[7px] h-0.5 w-3 shrink-0 bg-[#d9d3c7]" />
      <div className="flex flex-col justify-between gap-2 border-l border-[#d9d3c7] py-0.5 pl-2">
        {hired ? <DotColumn dot={hired} /> : null}
        {declined ? <DotColumn dot={declined} /> : null}
      </div>
    </div>
  );
}

function OffPath({ dot }: { dot: TimelineDot }) {
  return <DotColumn dot={dot} tone="off" />;
}

function DotColumn({ dot, tone = "main" }: { dot: TimelineDot; tone?: "main" | "off" }) {
  const active = dot.status === "current" || dot.status === "complete";
  const ring =
    tone === "off"
      ? active
        ? "border-[#9b3b2f] bg-[#9b3b2f]"
        : "border-[#c4b8ae] bg-white"
      : dot.paused
        ? "border-warning bg-warning"
        : dot.status === "current"
          ? "border-[#1f6f78] bg-[#1f6f78]"
          : dot.status === "complete"
            ? "border-[#14343a] bg-[#14343a]"
            : "border-[#c8c2b6] bg-white";
  const muted = dot.status === "dim" || (tone === "off" && !active);
  return (
    <div className={`w-20 shrink-0 ${muted ? "opacity-45" : ""}`} title={dot.paused ? "On hold" : undefined}>
      <span className={`inline-block size-4 rounded-full border-2 ${ring}`} />
      <p className={`mt-1 text-xs leading-tight whitespace-nowrap ${dot.status === "current" ? "font-semibold" : "font-medium"} ${tone === "off" && active ? "text-[#9b3b2f]" : ""}`}>
        {dot.label}
      </p>
      {dot.date || dot.status === "complete" || dot.status === "current" ? (
        <p className="text-[11px] text-muted">{dot.date ? formatWhen(dot.date) : "—"}</p>
      ) : (
        <p className="text-[11px] text-transparent">—</p>
      )}
      {dot.paused ? <p className="text-[11px] text-warning">On hold</p> : null}
    </div>
  );
}
