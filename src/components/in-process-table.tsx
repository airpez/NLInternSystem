"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { displayNextStep, isOverdue, todayInNewYork } from "@/lib/in-process";
import { ownerFilterOptions } from "@/lib/owners";
import { scoreLabel } from "@/lib/utils";

export type InProcessRow = {
  applicationId: string;
  name: string;
  positionTitle: string;
  positionSlug: string;
  stage: string;
  stageKey: string;
  owner: string | null;
  nextStep: string | null;
  nextStepDue: string | null;
  totalScore: string | null;
  daysInStage: number;
};

export function InProcessTable({
  rows,
  admins,
}: {
  rows: InProcessRow[];
  admins: { id: string; name: string }[];
}) {
  const today = todayInNewYork();
  const [position, setPosition] = useState("");
  const [stage, setStage] = useState("");
  const [owner, setOwner] = useState("");
  const positions = useMemo(() => unique(rows.map((row) => row.positionTitle)), [rows]);
  const stages = useMemo(() => unique(rows.map((row) => row.stage)), [rows]);
  const owners = ownerFilterOptions(admins.map((admin) => admin.name));
  const visible = rows.filter((row) => {
    if (position && row.positionTitle !== position) return false;
    if (stage && row.stage !== stage) return false;
    if (owner === "Unassigned" && row.owner) return false;
    if (owner && owner !== "Unassigned" && row.owner !== owner) return false;
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-3">
        <Filter label="Position" value={position} onChange={setPosition} options={positions} />
        <Filter label="Stage" value={stage} onChange={setStage} options={stages} />
        <Filter label="Owner" value={owner} onChange={setOwner} options={owners} />
      </div>
      <p className="text-sm text-muted">{visible.length} in process. Unknown and non-US applicants stay on the Applicants list.</p>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead className="bg-[#f7f3ea] text-xs tracking-wide text-muted uppercase">
            <tr>
              {["Name", "Position", "Stage", "Next step", "Owner", "Due", "Days in stage", "Total"].map((label) => (
                <th key={label} className="px-3 py-2 font-medium">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td className="px-3 py-8 text-muted" colSpan={8}>No one is in process for these filters.</td>
              </tr>
            ) : (
              visible.map((row) => {
                const overdue = isOverdue(row.nextStepDue, today);
                return (
                  <tr key={row.applicationId} className={`border-t border-border ${overdue ? "bg-[#f8ebe3]" : ""}`}>
                    <td className="px-3 py-3">
                      <Link className="font-medium underline" href={`/applications/${row.applicationId}`}>{row.name}</Link>
                    </td>
                    <td className="px-3 py-3">
                      <Link className="hover:underline" href={`/positions/${row.positionSlug}`}>{row.positionTitle}</Link>
                    </td>
                    <td className="px-3 py-3">
                      {row.stageKey === "on_hold" ? <Badge variant="warning">On hold</Badge> : row.stage}
                    </td>
                    <td className="px-3 py-3">{displayNextStep(row.stageKey, row.nextStep)}</td>
                    <td className="px-3 py-3">{row.owner ?? "Unassigned"}</td>
                    <td className="px-3 py-3">{row.nextStepDue ?? "—"}{overdue ? " overdue" : ""}</td>
                    <td className="px-3 py-3">{row.daysInStage}</td>
                    <td className="px-3 py-3">{scoreLabel(row.totalScore)}</td>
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
