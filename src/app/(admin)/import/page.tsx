import { Suspense } from "react";

import { CsvImporter } from "@/components/csv-importer";
import { listImportRuns, listPositions } from "@/server/queries";

export default function ImportPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading import…</p>}>
      <ImportContent />
    </Suspense>
  );
}

async function ImportContent() {
  const [positions, history] = await Promise.all([listPositions(), listImportRuns()]);
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">CSV import</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Map columns, then import. Rows with the same email collapse into one applicant. A row with no email is matched on the lowercase name plus applied date, so importing the same file again updates those people instead of duplicating them. A person who already exists is updated and not duplicated. New rows are marked source csv import and get an import activity. Import does not send email and does not change an existing stage. A sample of 47 fake applicants is in <code>sample/applicants.csv</code>. The real-file headers are in <code>docs/applicants-template.csv</code>.
        </p>
      </header>
      <CsvImporter
        positions={positions.map((position) => ({
          id: position.id,
          title: position.title,
          slug: position.slug,
        }))}
      />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Recent imports</h2>
        {history.available ? null : (
          <p className="text-sm text-muted">Import history is unavailable until the import_runs SQL has been applied.</p>
        )}
        {history.available && history.runs.length === 0 ? <p className="text-sm text-muted">No imports recorded yet.</p> : null}
        {history.runs.length ? (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
            {history.runs.map((run) => (
              <li key={run.id} className="px-3 py-2">
                <p className="font-medium">
                  {run.fileName || "CSV"} · {run.id}
                </p>
                <p className="text-muted">
                  {run.adminEmail || "unknown"} · {run.rowCount} rows · {formatCounts(run.counts)} · {run.startedAt.toISOString()}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

function formatCounts(counts: { created: number; updated: number; skipped: number; error: number }) {
  return `${counts.created} created, ${counts.updated} updated, ${counts.skipped} skipped, ${counts.error} errors`;
}
