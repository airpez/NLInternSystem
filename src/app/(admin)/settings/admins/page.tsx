import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addAdminAction, toggleAdminAction } from "@/server/actions";
import { requireAdmin } from "@/server/auth";
import { listAllAdmins } from "@/server/queries";

export default function AdminsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading admins…</p>}>
      <AdminsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminsContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const [adminList, current] = await Promise.all([listAllAdmins(), requireAdmin()]);
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Admins</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Every admin has full access. Accounts must be @nextlayer.us and on this list. The first admin is added with SQL because this page requires a signed-in admin.
        </p>
      </header>
      {params.error === "invalid" ? <p className="text-sm text-warning">Use a name and an @nextlayer.us email.</p> : null}
      {params.error === "self" ? <p className="text-sm text-warning">You cannot deactivate your own account.</p> : null}
      <Card className="divide-y divide-border">
        {adminList.map((admin) => (
          <div key={admin.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div>
              <p className="font-medium">{admin.name}</p>
              <p className="text-sm text-muted">{admin.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={admin.active ? "accent" : "neutral"}>{admin.active ? "Active" : "Inactive"}</Badge>
              <form action={toggleAdminAction}>
                <input name="id" type="hidden" value={admin.id} />
                <Button disabled={admin.id === current.id} type="submit" variant="outline">
                  {admin.active ? "Deactivate" : "Activate"}
                </Button>
              </form>
            </div>
          </div>
        ))}
      </Card>
      <form action={addAdminAction} className="grid max-w-xl gap-2 md:grid-cols-[1fr_1fr_auto]">
        <Input name="name" placeholder="Name" required />
        <Input name="email" placeholder="name@nextlayer.us" required type="email" />
        <Button type="submit">Add admin</Button>
      </form>
    </div>
  );
}
