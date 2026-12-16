import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FactorDef, RubricRules } from "@/lib/rubric";
import { type FactorScore, type ScoreSnapshot } from "@/lib/rubric-score";
import { overrideFactorAction } from "@/server/rubric-actions";

export function ScoreCard({
  applicationId,
  rubric,
  snapshot,
  aiConfigured,
}: {
  applicationId: string;
  rubric: { id: string; title: string; version: number; factors: FactorDef[]; rules: RubricRules } | null;
  snapshot: ScoreSnapshot | null;
  aiConfigured: boolean;
}) {
  if (!rubric) {
    return <p className="text-sm text-muted">This position has no rubric yet. Scores are labels only and never change the stage.</p>;
  }
  return (
    <div id="score">
      <p className="text-xs text-muted">
        {rubric.title} · v{rubric.version}. A label only. It does not change the stage or send email.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {snapshot?.flags.map((flag) => (
          <Badge key={flag.id} variant="warning">
            {flag.label}
          </Badge>
        ))}
        {snapshot?.cutoffs.map((cutoff) => (
          <Badge key={cutoff.id} variant="neutral">
            {cutoff.id}: {cutoff.effect}
          </Badge>
        ))}
        {snapshot?.bank ? <Badge variant="accent">{snapshot.bank}, not ranked</Badge> : null}
      </div>
      <div className="space-y-1">
        {rubric.factors.map((factor) => {
          const scored = snapshot?.factors.find((item) => item.key === factor.key) ?? null;
          const aiError = snapshot?.aiInput?.errors?.find((item) => item.key === factor.key)?.message;
          return (
            <FactorRow
              key={factor.key}
              aiError={aiError}
              applicationId={applicationId}
              factor={factor}
              rubricId={rubric.id}
              scored={scored}
            />
          );
        })}
      </div>
      {snapshot?.aiError ? <p className="mt-2 text-sm text-warning">{snapshot.aiError}</p> : null}
      {!aiConfigured ? <p className="mt-2 text-sm text-muted">No AI provider is configured, so nothing suggests a level.</p> : null}
    </div>
  );
}

function FactorRow({
  applicationId,
  rubricId,
  factor,
  scored,
  aiError,
}: {
  applicationId: string;
  rubricId: string;
  factor: FactorDef;
  scored: FactorScore | null;
  aiError?: string;
}) {
  const applied = scored?.applied;
  return (
    <details className="border-t border-border py-2">
      <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{factor.name}</span>
        <span className="text-sm text-muted">
          {applied ? `${applied.points} / ${factor.maxPoints} · ${applied.label}` : `— / ${factor.maxPoints}`}
        </span>
      </summary>
      <div className="mt-2 space-y-2">
      {factor.why ? <p className="text-sm text-muted">{factor.why}</p> : null}
      {scored?.ai ? (
        <p className="text-sm">
          AI suggested: {scored.ai.points} · {scored.ai.label}
          {scored.ai.reason ? `. ${scored.ai.reason}` : ""}
          {scored.ai.evidence ? ` “${scored.ai.evidence}”` : ""}
        </p>
      ) : null}
      {aiError && !scored?.ai ? <p className="text-sm text-warning">{aiError}</p> : null}
      {scored?.auto ? <p className="text-sm">Auto: {scored.auto.points} · {scored.auto.label}. {scored.auto.evidence}</p> : null}
      {!scored?.auto && !scored?.ai ? <p className="text-sm text-muted">No auto score. Pick the level the evidence supports.</p> : null}
      {scored?.reviewer ? <p className="text-sm">Reviewer: {scored.reviewer.points} · {scored.reviewer.label}</p> : null}
      {factor.style === "sum_parts" ? (
        <div className="mt-2 space-y-2">
          {(factor.parts ?? []).map((part) => (
            <form key={part.id} action={overrideFactorAction} className="flex flex-wrap items-center gap-1">
              <input name="applicationId" type="hidden" value={applicationId} />
              <input name="rubricId" type="hidden" value={rubricId} />
              <input name="factorKey" type="hidden" value={factor.key} />
              <input name="partId" type="hidden" value={part.id} />
              <span className="mr-1 text-sm">{part.name}</span>
              {part.levels.map((level) => {
                const chosen = applied?.parts?.find((item) => item.id === part.id)?.levelId === level.id;
                return (
                  <Button key={level.id} name="levelId" size="sm" type="submit" value={level.id} variant={chosen ? "default" : "outline"}>
                    {level.points} {level.label}
                  </Button>
                );
              })}
            </form>
          ))}
        </div>
      ) : (
        <form action={overrideFactorAction} className="mt-2 flex flex-wrap gap-1">
          <input name="applicationId" type="hidden" value={applicationId} />
          <input name="rubricId" type="hidden" value={rubricId} />
          <input name="factorKey" type="hidden" value={factor.key} />
          {factor.style === "count"
            ? (factor.countPoints ?? []).map((row) => (
                <Button
                  key={row.count}
                  name="count"
                  size="sm"
                  type="submit"
                  value={String(row.count)}
                  variant={applied?.count === row.count ? "default" : "outline"}
                >
                  {row.count} = {row.points}
                </Button>
              ))
            : (factor.levels ?? []).map((level) => (
                <Button
                  key={level.id}
                  name="levelId"
                  size="sm"
                  type="submit"
                  value={level.id}
                  variant={applied?.levelId === level.id ? "default" : "outline"}
                >
                  {level.points} {level.label}
                </Button>
              ))}
          {scored?.reviewer ? (
            <Button name="clear" size="sm" type="submit" value="1" variant="ghost">
              Clear choice
            </Button>
          ) : null}
        </form>
      )}
      </div>
    </details>
  );
}
