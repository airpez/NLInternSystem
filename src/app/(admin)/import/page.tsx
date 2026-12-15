import { Suspense } from "react";

import { CsvImporter } from "@/components/csv-importer";
import { listPositions } from "@/server/queries";

export default function ImportPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading import…</p>}>
      <ImportContent />
    </Suspense>
  );
}

async function ImportContent() {
  const positions = await listPositions();
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">CSV import</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Map columns, then import. Rows with the same email collapse into one applicant. A person who already exists is updated and not duplicated. New rows are marked source csv import and get an import activity. A sample of 47 fake applicants is in <code>sample/applicants.csv</code>.
        </p>
      </header>
      <CsvImporter
        positions={positions.map((position) => ({
          id: position.id,
          title: position.title,
          slug: position.slug,
        }))}
      />
    </div>
  );
}
