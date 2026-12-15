import { normalizeHeader, parseCsv } from "@/lib/csv";
import { isDocSource, isDocType, type DocSource, type DocType } from "@/lib/documents";

export type ManifestRow = {
  line: number;
  name: string;
  docType: string;
  filePath: string;
  source: string;
};

export type ManifestMatch =
  | { status: "matched"; row: ManifestRow; applicantId: string; docType: DocType; source: DocSource }
  | { status: "no_match"; row: ManifestRow }
  | { status: "ambiguous"; row: ManifestRow; applicantIds: string[] }
  | { status: "invalid"; row: ManifestRow; reason: string };

export function parseDocumentManifest(text: string): { rows: ManifestRow[] } | { error: string } {
  const table = parseCsv(text);
  if (table.headers.length === 0) return { error: "The manifest is empty." };
  const headers = table.headers.map((header) => normalizeHeader(header));
  const index = (name: string) => headers.indexOf(name);
  for (const column of ["name", "doc_type", "file_path", "source"]) {
    if (index(column) < 0) return { error: `The manifest is missing the ${column} column.` };
  }
  const rows = table.rows.map((row, offset) => ({
    line: offset + 2,
    name: row[index("name")] ?? "",
    docType: (row[index("doc_type")] ?? "").trim(),
    filePath: (row[index("file_path")] ?? "").trim(),
    source: (row[index("source")] ?? "").trim(),
  }));
  return { rows };
}

/**
 * Match manifest names to existing applicants. Never creates an applicant.
 * The key is lower(trim(name)). Two applicants with that same key are ambiguous.
 */
export function matchDocumentManifest(
  rows: ManifestRow[],
  applicants: { id: string; name: string }[],
): ManifestMatch[] {
  const byName = new Map<string, string[]>();
  for (const applicant of applicants) {
    const key = applicant.name.trim().toLowerCase();
    if (!key) continue;
    const ids = byName.get(key) ?? [];
    ids.push(applicant.id);
    byName.set(key, ids);
  }

  return rows.map((row) => {
    const name = row.name.trim().toLowerCase();
    if (!name) return { status: "invalid", row, reason: "Name is blank." };
    if (!row.filePath) return { status: "invalid", row, reason: "file_path is blank." };
    if (row.filePath.split(/[/\\]/).includes("..")) return { status: "invalid", row, reason: "file_path cannot contain .." };
    if (!isDocType(row.docType)) return { status: "invalid", row, reason: `Unknown doc_type "${row.docType}".` };
    const source = row.source || "email_import";
    if (!isDocSource(source)) return { status: "invalid", row, reason: `Unknown source "${row.source}".` };
    const ids = byName.get(name) ?? [];
    if (ids.length === 0) return { status: "no_match", row };
    if (ids.length > 1) return { status: "ambiguous", row, applicantIds: ids };
    return { status: "matched", row, applicantId: ids[0], docType: row.docType, source };
  });
}

export function isSameStoredDocument(
  existing: { fileName: string; sizeBytes: number }[],
  fileName: string,
  sizeBytes: number,
) {
  return existing.some((document) => document.fileName === fileName && document.sizeBytes === sizeBytes);
}

export function siblingResumeTextPath(filePath: string) {
  const normalized = filePath.replace(/\\/g, "/");
  const slash = normalized.lastIndexOf("/");
  const directory = slash >= 0 ? normalized.slice(0, slash) : "";
  return directory ? `${directory}/resume.txt` : "resume.txt";
}
