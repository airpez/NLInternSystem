import type { ReactNode } from "react";

import { DisclosureCard } from "@/components/disclosure-card";
import { Badge } from "@/components/ui/badge";
import { locationFlag } from "@/lib/utils";
import type { RubricRules } from "@/lib/rubric";
import { displayScore, type ScoreSnapshot } from "@/lib/rubric-score";
import { scoreHighlights } from "@/lib/score-highlights";
import type { WorkLink } from "@/lib/work-links";

export function ApplicantHighlights({
  usBased,
  snapshot,
  rules,
  links,
  scoring,
  aside,
}: {
  usBased: boolean | null;
  snapshot: ScoreSnapshot | null;
  rules: RubricRules | null;
  links: WorkLink[];
  scoring: ReactNode;
  aside?: ReactNode;
}) {
  const shown = snapshot && rules ? displayScore(snapshot.factors, rules) : null;
  const highlights = snapshot ? scoreHighlights(snapshot.factors) : null;
  const flag = locationFlag(usBased);
  return (
    <DisclosureCard
      title="Highlights"
      aside={aside}
      preview={
        <span className="block space-y-3">
          <span className="flex flex-wrap items-end justify-between gap-3">
            <span className="block">
              <span className="block text-5xl font-semibold tracking-tight">{shown ? shown.total : "—"}</span>
              <span className="mt-1 block text-sm text-muted">
                {shown ? shown.tier : "Needs scoring"}
                {shown?.aiSuggested ? <span className="ml-2 rounded-full bg-[#ece7dc] px-2 py-0.5 text-xs">AI</span> : null}
                {shown && shown.missing > 0 ? (
                  <span className="ml-2 text-xs text-warning">{shown.missing === 1 ? "1 factor missing" : `${shown.missing} factors missing`}</span>
                ) : null}
              </span>
            </span>
            {flag ? <Badge variant={flag.variant}>{flag.label}</Badge> : null}
          </span>
          {highlights?.strengths.length ? (
            <span className="block text-sm">
              {highlights.strengths.map((line) => (
                <span key={line.name} className="mt-1 block">
                  <span className="font-medium">{line.name}</span>
                  <span className="text-muted"> · {line.line || `${line.points} points`}</span>
                </span>
              ))}
            </span>
          ) : null}
          {highlights?.biggest ? (
            <span className="block text-sm">
              <span className="font-medium">{highlights.biggest.name}</span>
              <span className="text-muted">
                {" "}
                · lost {highlights.biggest.gap}
                {highlights.biggest.line ? ` · ${highlights.biggest.line}` : ""}
              </span>
            </span>
          ) : null}
          {links.length ? (
            <span className="flex flex-wrap gap-2">
              {links.map((link) => (
                <a
                  key={link.href}
                  className="rounded-full bg-[#ece7dc] px-2.5 py-1 text-xs font-medium text-[#3d3832] hover:bg-[#e0d9cc]"
                  href={link.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {link.label}
                </a>
              ))}
            </span>
          ) : null}
        </span>
      }
    >
      {scoring}
    </DisclosureCard>
  );
}
