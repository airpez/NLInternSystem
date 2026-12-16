"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { ScoreCell } from "@/components/score-ai-button";
import { Badge } from "@/components/ui/badge";
import { displayNextStep, IN_PROCESS_STAGE_OPTIONS, isOverdue, todayInNewYork } from "@/lib/in-process";
import { locationFlag } from "@/lib/utils";
import { compareListScore, scoreButtonReason, type ListScoreKind } from "@/lib/list-score";
import { ownerFilterOptions } from "@/lib/owners";

export type InProcessRow = {
  applicationId: string;
  name: string;
  positionTitle: string;
  positionSlug: string;
  stage: string;
  stageKey: string;
  usBased: boolean | null;
  owner: string | null;
  nextStep: string | null;
  nextStepDue: string | null;
  totalScore: string | null;
  scoreKind: ListScoreKind;
  scoreText: string;
  scoreSort: number | null;
  aiSuggested: boolean;
  missingFactors: number;
  rubricId: string | null;
  daysInStage: number;
};

export function InProcessTable({
  rows,
  admins,
  aiConfigured = false,
  aiReason = "The XAI API key is not set.",
}: {
  rows: InProcessRow[];
  admins: { id: string; name: string }[];
  aiConfigured?: boolean;
  aiReason?: string;
}) {
  const today = todayInNewYork();
  const [position, setPosition] = useState("");
  const [stage, setStage] = useState("");
  const [owner, setOwner] = useState("");
  const [highestFirst, setHighestFirst] = useState<boolean | null>(null);
  const positions = useMemo(() => unique(rows.map((row) => row.positionTitle)), [rows]);
  const stages = [...IN_PROCESS_STAGE_OPTIONS];
  const owners = ownerFilterOptions(admins.map((admin) => admin.name));
  const visible = rows.filter((row) => {
    if (position && row.positionTitle !== position) return false;
    if (stage && row.stage !== stage) return false;
    if (owner === "Unassigned" && row.owner) return false;
    if (owner && owner !== "Unassigned" && row.owner !== owner) return false;
    return true;
  });
  const shown = useMemo(() => {
    if (highestFirst == null) return visible;
    return [...visible].sort((a, b) => compareListScore(a.scoreSort, b.scoreSort, highestFirst));
  }, [highestFirst, visible]);

  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-3">
        <Filter label="Position" value={position} onChange={setPosition} options={positions} />
        <Filter label="Stage" value={stage} onChange={setStage} options={stages} />
        <Filter label="Owner" value={owner} onChange={setOwner} options={owners} />
      </div>
      <p className="text-sm text-muted">{visible.length} in process.</p>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead className="bg-[#f7f3ea] text-xs tracking-wide text-muted uppercase">
            <tr>
              {["Name", "Position", "Stage", "Next step", "Owner", "Due", "Days in stage"].map((label) => (
                <th key={label} className="px-3 py-2 font-medium">{label}</th>
              ))}
              <th className="px-3 py-2 font-medium">
                <button
                  className="inline-flex items-center gap-1"
                  type="button"
                  onClick={() => setHighestFirst((current) => (current == null ? true : !current))}
                >
                  Score
                  <span aria-hidden>{highestFirst == null ? "" : highestFirst ? "↓" : "↑"}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td className="px-3 py-8 text-muted" colSpan={8}>No one is in process for these filters.</td>
              </tr>
            ) : (
              shown.map((row) => {
                const overdue = isOverdue(row.nextStepDue, today);
                const flag = locationFlag(row.usBased);
                return (
                  <tr key={row.applicationId} className={`border-t border-border ${overdue ? "bg-[#f8ebe3]" : ""}`}>
                    <td className="px-3 py-3">
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <Link className="font-medium underline" href={`/applications/${row.applicationId}`}>{row.name}</Link>
                        {flag ? <Badge variant={flag.variant}>{flag.label}</Badge> : null}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <Link className="hover:underline" href={`/positions/${row.positionSlug}`}>{row.positionTitle}</Link>
                    </td>
                    <td className="px-3 py-3">
                      {row.stageKey === "on_hold" ? <Badge variant="warning">On hold</Badge> : row.stage}
                    </td>
                    <td className="px-3 py-3">
                      <p>{displayNextStep(row.stageKey)}</p>
                      {row.nextStep?.trim() ? <p className="text-xs text-muted">{row.nextStep.trim()}</p> : null}
                    </td>
                    <td className="px-3 py-3">{row.owner ?? "Unassigned"}</td>
                    <td className="px-3 py-3">{row.nextStepDue ?? "—"}{overdue ? " overdue" : ""}</td>
                    <td className="px-3 py-3">{row.daysInStage}</td>
                    <td className="px-3 py-3">
                      <ScoreCell
                        applicationId={row.applicationId}
                        enabled={aiConfigured && Boolean(row.rubricId)}
                        aiSuggested={row.aiSuggested}
                        kind={row.scoreKind}
                        missing={row.missingFactors}
                        reason={scoreButtonReason(aiConfigured, Boolean(row.rubricId), aiReason)}
                        rubricId={row.rubricId}
                        text={row.scoreText}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <select aria-label={label} className="h-9 rounded-md border border-border bg-white px-3 text-sm" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option} value={option}>{option}</option>
      ))}
    </select>
  );
}

function unique(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}
