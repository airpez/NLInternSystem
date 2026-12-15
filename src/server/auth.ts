import { cache } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { decideAccess } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { findAdminByEmail } from "@/server/queries";

export const getCurrentAdmin = cache(async () => {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email ?? null;
  const admin = email ? await findAdminByEmail(email) : null;
  return {
    user: data.user,
    email,
    admin,
    decision: decideAccess(email, admin),
  };
});

export async function requireAdmin() {
  const current = await getCurrentAdmin();
  if (current.decision === "ok" && current.admin) return current.admin;
  if (current.user) {
    const error = current.decision === "domain" ? "domain" : "allowlist";
    redirect(`/auth/reject?error=${error}`);
  }
  redirect("/login");
}
