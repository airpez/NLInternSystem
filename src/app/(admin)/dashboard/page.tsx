import Link from "next/link";
import { Suspense } from "react";

import { dashboardCounts } from "@/lib/dashboard";
import { listApplications } from "@/server/queries";

export const maxDuration = 120;

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading dashboard…</p>}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const rows = await listApplications();
  const counts = dashboardCounts(rows);
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">Counts only. Nothing here changes a stage or sends email.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <Metric href="/applicants" label="Total applicants" value={counts.total} note="Every application, including withdrawn." />
        <Metric href="/applicants?score=high" label="High-score applicants" value={counts.high} note="Clamped score at or above the position threshold, or 80 when none is set." />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric href="/in-process" label="In process" value={counts.inProcess} compact />
        <Metric href="/applicants?score=needs" label="Needs scoring" value={counts.needsScoring} compact />
        <Metric href="/applicants?week=1" label="New this week" value={counts.newThisWeek} compact />
      </div>
    </div>
  );
}

function Metric({
  href,
  label,
  value,
  note,
  compact = false,
}: {
  href: string;
  label: string;
  value: number;
  note?: string;
  compact?: boolean;
}) {
  return (
    <Link href={href} className="block rounded-xl border border-border bg-card p-5 hover:bg-[#f7f3ea]">
      <p className="text-sm text-muted">{label}</p>
      <p className={compact ? "mt-1 text-3xl font-semibold tracking-tight" : "mt-2 text-5xl font-semibold tracking-tight"}>{value}</p>
      {note ? <p className="mt-2 text-xs text-muted">{note}</p> : null}
    </Link>
  );
}
