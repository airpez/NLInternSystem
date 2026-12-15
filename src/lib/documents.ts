import { sanitizeFilename } from "@/lib/resume";

export const DOCUMENT_BUCKET = "applicant-documents";
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const DOC_TYPES = ["resume", "transcript", "cover_letter", "other"] as const;
export const DOC_SOURCES = ["formbricks", "admin_upload", "email_import", "form"] as const;

export type DocType = (typeof DOC_TYPES)[number];
export type DocSource = (typeof DOC_SOURCES)[number];

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const EXTENSION_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": DOCX_MIME,
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export function isDocType(value: string): value is DocType {
  return (DOC_TYPES as readonly string[]).includes(value);
}

export function isDocSource(value: string): value is DocSource {
  return (DOC_SOURCES as readonly string[]).includes(value);
}

export function docTypeLabel(value: string) {
  if (value === "cover_letter") return "Cover letter";
  if (value === "resume") return "Resume";
  if (value === "transcript") return "Transcript";
  if (value === "other") return "Other";
  return value;
}

export function canPreviewInline(mimeType: string) {
  return mimeType === "application/pdf" || mimeType.startsWith("image/");
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sniffDocumentMime(bytes: Buffer) {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return DOCX_MIME;
  }
  return null;
}

export function validateApplicantUpload(input: {
  filename: string;
  declaredMime: string;
  bytes: Buffer;
  docType: string;
}): { ok: true; filename: string; mimeType: string; docType: DocType } | { ok: false; error: string } {
  if (!isDocType(input.docType)) return { ok: false, error: "Choose resume, transcript, cover letter, or other." };
  if (input.bytes.byteLength === 0) return { ok: false, error: "The file is empty." };
  if (input.bytes.byteLength > MAX_DOCUMENT_BYTES) return { ok: false, error: "File must be 10 MB or smaller." };

  const extension = extensionOf(input.filename);
  const expected = EXTENSION_MIME[extension];
  if (!expected) return { ok: false, error: "Use a PDF, DOCX, PNG, JPG, or WebP file." };

  const sniffed = sniffDocumentMime(input.bytes);
  if (sniffed !== expected) return { ok: false, error: "The file contents do not match its type." };

  const declared = input.declaredMime.split(";")[0]?.trim().toLowerCase() ?? "";
  const declaredNormalized = declared === "image/jpg" ? "image/jpeg" : declared;
  if (declaredNormalized && declaredNormalized !== "application/octet-stream" && declaredNormalized !== expected) {
    return { ok: false, error: "The file contents do not match its type." };
  }

  return { ok: true, filename: sanitizeFilename(input.filename), mimeType: expected, docType: input.docType };
}

export function documentObjectPath(applicantId: string, documentId: string, filename: string) {
  return `applicants/${applicantId}/${documentId}/${sanitizeFilename(filename)}`;
}

export function isDocumentObjectPath(path: string) {
  return /^applicants\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[^/]+$/i.test(path);
}

function extensionOf(filename: string) {
  const base = filename.split(/[/\\]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot).toLowerCase() : "";
}
