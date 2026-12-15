"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { activities, applicantDocuments, applications } from "@/db/schema";
import { docTypeLabel, validateApplicantUpload } from "@/lib/documents";
import { requireAdmin } from "@/server/auth";
import { insertApplicantDocument, removeDocumentObject } from "@/server/document-storage";
import { createImportLog } from "@/server/import-log";

export async function uploadDocumentAction(
  _previous: { error: string | null } | null,
  formData: FormData,
): Promise<{ error: string | null }> {
  const admin = await requireAdmin();
  const applicationId = String(formData.get("applicationId") ?? "");
  const docType = String(formData.get("docType") ?? "");
  const file = formData.get("file");
  if (!applicationId) return { error: "Application not found." };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file." };

  const bytes = Buffer.from(await file.arrayBuffer());
  const log = createImportLog();
  log.start({ adminEmail: admin.email, fileName: file.name, fileSize: file.size, rowCount: 1 });
  const checked = validateApplicantUpload({
    filename: file.name,
    declaredMime: file.type,
    bytes,
    docType,
  });
  if (!checked.ok) {
    log.file({ fileName: file.name, size: file.size, upload: "rejected", extraction: "not-run" });
    log.finish();
    return { error: checked.error };
  }

  const db = getDb();
  const [application] = await db
    .select({ applicantId: applications.applicantId })
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!application) {
    log.file({ fileName: checked.filename, size: bytes.byteLength, upload: "rejected", extraction: "not-run" });
    log.finish();
    return { error: "Application not found." };
  }

  try {
    const saved = await db.transaction(async (tx) => {
      const stored = await insertApplicantDocument(tx, {
        applicantId: application.applicantId,
        filename: checked.filename,
        mimeType: checked.mimeType,
        bytes,
        docType: checked.docType,
        source: "admin_upload",
        uploadedBy: admin.id,
      });
      await tx.insert(activities).values({
        applicationId,
        adminId: admin.id,
        actor: "admin",
        type: "document",
        body: `Uploaded ${docTypeLabel(checked.docType).toLowerCase()} ${checked.filename}.`,
        metadata: { documentId: stored.id },
      });
      await tx.update(applications).set({ lastActivityAt: new Date() }).where(eq(applications.id, applicationId));
      return stored;
    });
    log.file({
      fileName: checked.filename,
      size: bytes.byteLength,
      upload: "ok",
      extraction: saved.extraction,
      chars: saved.chars,
    });
  } catch (error) {
    console.error("Document upload failed");
    log.file({ fileName: checked.filename, size: bytes.byteLength, upload: "failed", extraction: "not-run" });
    log.finish();
    return { error: error instanceof Error && !/eyJ|service_role/i.test(error.message) ? error.message : "The file could not be saved." };
  }

  log.finish();
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/applicants");
  return { error: null };
}

export async function deleteDocumentAction(applicationId: string, documentId: string) {
  const admin = await requireAdmin();
  const db = getDb();
  const [row] = await db
    .select({
      id: applicantDocuments.id,
      filePath: applicantDocuments.filePath,
      fileName: applicantDocuments.fileName,
      docType: applicantDocuments.docType,
    })
    .from(applicantDocuments)
    .innerJoin(applications, eq(applications.applicantId, applicantDocuments.applicantId))
    .where(and(eq(applicantDocuments.id, documentId), eq(applications.id, applicationId)))
    .limit(1);
  if (!row) redirect(`/applications/${applicationId}`);

  try {
    await removeDocumentObject(row.filePath);
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (!message.includes("not found")) {
      redirect(`/applications/${applicationId}?documentError=delete`);
    }
  }

  await db.transaction(async (tx) => {
    await tx.delete(applicantDocuments).where(eq(applicantDocuments.id, row.id));
    await tx.insert(activities).values({
      applicationId,
      adminId: admin.id,
      actor: "admin",
      type: "document",
      body: `Deleted ${docTypeLabel(row.docType).toLowerCase()} ${row.fileName}. The applicant was kept.`,
      metadata: { documentId: row.id },
    });
    await tx.update(applications).set({ lastActivityAt: new Date() }).where(eq(applications.id, applicationId));
  });

  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/applicants");
  redirect(`/applications/${applicationId}`);
}
