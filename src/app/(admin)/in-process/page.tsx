import { Suspense } from "react";

import { InProcessTable } from "@/components/in-process-table";
import { listActiveAdmins, listInProcess } from "@/server/queries";

export default function InProcessPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading in process…</p>}>
      <InProcessContent />
    </Suspense>
  );
}

async function InProcessContent() {
  const [rows, admins] = await Promise.all([listInProcess(), listActiveAdmins()]);
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">In Process</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          US-based applicants who meet requirements and are not hired, declined, rejected, or withdrawn. On hold stays here.
        </p>
      </header>
      <InProcessTable rows={rows} admins={admins.map((admin) => ({ id: admin.id, name: admin.name }))} />
    </div>
  );
}
