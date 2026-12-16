import { Suspense } from "react";

import { ApplicantsTable } from "@/components/applicants-table";
import { applicationsForPosition, matchingPosition } from "@/lib/applicants-filter";
import { scoringAiStatus } from "@/server/scoring-ai";
import { listActiveAdmins, listApplications, listPositions } from "@/server/queries";

export const maxDuration = 120;

export default function ApplicantsPage({ searchParams }: { searchParams: Promise<{ position?: string; score?: string; week?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading applicants…</p>}>
      <ApplicantsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ApplicantsContent({ searchParams }: { searchParams: Promise<{ position?: string; score?: string; week?: string }> }) {
  const query = await searchParams;
  const [rows, admins, positions, ai] = await Promise.all([
    listApplications(),
    listActiveAdmins(),
    listPositions(),
    scoringAiStatus(),
  ]);
  const choices = positions.map((position) => ({ slug: position.slug, title: position.title }));
  const selected = matchingPosition(choices, query.position);
  const visible = applicationsForPosition(rows, selected?.slug ?? null);
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{selected?.title ?? "All positions"}</h1>
        <p className="mt-1 text-sm text-muted">Every application, with non-US applicants flagged and kept in the list.</p>
      </header>
      <ApplicantsTable
        admins={admins.map((admin) => ({ id: admin.id, name: admin.name }))}
        aiConfigured={ai.available}
        aiReason={ai.reason}
        positionSlug={selected?.slug ?? ""}
        positions={choices}
        rows={visible}
        score={query.score === "high" || query.score === "needs" ? query.score : ""}
        showPosition
        week={query.week === "1"}
      />
    </div>
  );
}
