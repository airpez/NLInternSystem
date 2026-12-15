import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { applicantDocuments } from "@/db/schema";
import { canPreviewInline, isDocumentObjectPath } from "@/lib/documents";
import { requireAdmin } from "@/server/auth";
import { signDocumentUrl } from "@/server/document-storage";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await context.params;
  const [document] = await getDb()
    .select({
      filePath: applicantDocuments.filePath,
      fileName: applicantDocuments.fileName,
      mimeType: applicantDocuments.mimeType,
    })
    .from(applicantDocuments)
    .where(eq(applicantDocuments.id, id))
    .limit(1);
  if (!document || !isDocumentObjectPath(document.filePath)) {
    return NextResponse.json({ error: "No document" }, { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  if (!download && !canPreviewInline(document.mimeType)) {
    return NextResponse.json({ error: "This file opens as a download." }, { status: 415 });
  }

  try {
    const signed = await signDocumentUrl(document.filePath, download ? document.fileName : undefined);
    return NextResponse.redirect(signed);
  } catch {
    return NextResponse.json({ error: "Could not sign the document URL" }, { status: 500 });
  }
}
