import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { applicants, applications } from "@/db/schema";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await context.params;
  const [row] = await getDb()
    .select({ path: applicants.resumePath })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .where(eq(applications.id, id))
    .limit(1);
  if (!row?.path || !/^applicants\/[0-9a-f-]+\/[^/]+$/i.test(row.path)) {
    return NextResponse.json({ error: "No resume" }, { status: 404 });
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase.storage.from("resumes").createSignedUrl(row.path, 60);
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Could not sign the resume URL" }, { status: 500 });
  }
  return NextResponse.redirect(data.signedUrl);
}
