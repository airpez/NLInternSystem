import { randomUUID } from "node:crypto";

import type { DatabaseTransaction } from "@/db";
import { applicantDocuments } from "@/db/schema";
import {
  DOCUMENT_BUCKET,
  documentObjectPath,
  isDocumentObjectPath,
  type DocSource,
  type DocType,
} from "@/lib/documents";
import { extractResumeText } from "@/lib/resume";
import { createAdminClient } from "@/lib/supabase/admin";

export async function uploadDocumentObject(path: string, bytes: Buffer, contentType: string) {
  const supabase = createAdminClient();
  const { error } = await supabase.storage.from(DOCUMENT_BUCKET).upload(path, bytes, {
    contentType,
    upsert: false,
  });
  if (error) throw new Error(error.message);
}

export async function removeDocumentObject(path: string) {
  if (!isDocumentObjectPath(path)) throw new Error("Unexpected document path");
  const supabase = createAdminClient();
  const { error } = await supabase.storage.from(DOCUMENT_BUCKET).remove([path]);
  if (error) throw new Error(error.message);
}

export async function signDocumentUrl(path: string, downloadName?: string) {
  if (!isDocumentObjectPath(path)) throw new Error("Unexpected document path");
  const supabase = createAdminClient();
  const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(
    path,
    120,
    downloadName ? { download: downloadName } : undefined,
  );
  if (error || !data?.signedUrl) throw new Error(error?.message || "Could not sign the document URL");
  return data.signedUrl;
}

export async function insertApplicantDocument(
  tx: DatabaseTransaction,
  input: {
    applicantId: string;
    filename: string;
    mimeType: string;
    bytes: Buffer;
    docType: DocType;
    source: DocSource;
    uploadedBy: string | null;
    extractedText?: string | null;
  },
) {
  const id = randomUUID();
  const filePath = documentObjectPath(input.applicantId, id, input.filename);
  await uploadDocumentObject(filePath, input.bytes, input.mimeType);
  const extracted =
    input.extractedText !== undefined
      ? input.extractedText
      : (await extractResumeText(input.filename, input.bytes)) || null;
  await tx.insert(applicantDocuments).values({
    id,
    applicantId: input.applicantId,
    filePath,
    fileName: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.bytes.byteLength,
    docType: input.docType,
    source: input.source,
    uploadedBy: input.uploadedBy,
    extractedText: extracted && extracted.trim() ? extracted.trim() : null,
  });
  return { id, filePath, extractedText: extracted && extracted.trim() ? extracted.trim() : null };
}
