import { Suspense } from "react";

import { ApplicantsTable } from "@/components/applicants-table";
import { listActiveAdmins, listApplications } from "@/server/queries";

export default function ApplicantsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading applicants…</p>}>
      <ApplicantsContent />
    </Suspense>
  );
}

async function ApplicantsContent() {
  const [rows, admins] = await Promise.all([listApplications(), listActiveAdmins()]);
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">All positions</h1>
        <p className="mt-1 text-sm text-muted">Every application, with non-US applicants flagged and kept in the list.</p>
      </header>
      <ApplicantsTable rows={rows} showPosition admins={admins.map((admin) => ({ id: admin.id, name: admin.name }))} />
    </div>
  );
}
