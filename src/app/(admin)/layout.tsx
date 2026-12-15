import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { requireAdmin } from "@/server/auth";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Loading…</p>}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}

async function AdminFrame({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <AppShell admin={{ name: admin.name, email: admin.email }}>
      <div className="px-5 py-6 md:px-8">{children}</div>
    </AppShell>
  );
}
