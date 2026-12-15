import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { inArray } from "drizzle-orm";

import { getDb, getSql } from "@/db";
import { applicantDocuments, applicants } from "@/db/schema";
import {
  isSameStoredDocument,
  matchDocumentManifest,
  parseDocumentManifest,
  siblingResumeTextPath,
} from "@/lib/document-backfill";
import { validateApplicantUpload } from "@/lib/documents";
import { extractResumeText, sanitizeFilename } from "@/lib/resume";
import { insertApplicantDocument } from "@/server/document-storage";

loadLocalEnv();

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "";
  console.error(
    /postgres:\/\/|password|service_role|eyJ/i.test(message) ? "Import failed. Check .env.local." : message.slice(0, 300) || "Import failed.",
  );
  process.exit(1);
});

async function main() {
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const dirFlag = args.indexOf("--dir");
const dir = dirFlag >= 0 ? args[dirFlag + 1] : "";

if (!dir) {
  console.error("Usage: npm run import:documents -- --dir <applicants folder> [--dry-run]");
  process.exit(1);
}

const root = path.resolve(dir);
const manifestPath = path.join(root, "documents.csv");
if (!existsSync(manifestPath)) {
  console.error(`No documents.csv in ${root}`);
  process.exit(1);
}

const parsed = parseDocumentManifest(readFileSync(manifestPath, "utf8"));
if ("error" in parsed) {
  console.error(parsed.error);
  process.exit(1);
}

const db = getDb();
const people = await db.select({ id: applicants.id, name: applicants.name }).from(applicants);
const matches = matchDocumentManifest(parsed.rows, people);
const matchedIds = matches.flatMap((match) => (match.status === "matched" ? [match.applicantId] : []));
const existing = matchedIds.length
  ? await db
      .select({
        applicantId: applicantDocuments.applicantId,
        fileName: applicantDocuments.fileName,
        sizeBytes: applicantDocuments.sizeBytes,
      })
      .from(applicantDocuments)
      .where(inArray(applicantDocuments.applicantId, matchedIds))
  : [];

const summary = {
  uploaded: 0,
  skipped: 0,
  noMatch: [] as string[],
  ambiguous: [] as string[],
  invalid: [] as string[],
  missing: [] as string[],
  failed: [] as string[],
};

for (const match of matches) {
  const label = `${match.row.name || "(blank)"} (line ${match.row.line})`;
  if (match.status === "no_match") {
    summary.noMatch.push(label);
    continue;
  }
  if (match.status === "ambiguous") {
    summary.ambiguous.push(`${label} matches ${match.applicantIds.length} applicants`);
    continue;
  }
  if (match.status === "invalid") {
    summary.invalid.push(`${label}: ${match.reason}`);
    continue;
  }

  let absolute: string;
  try {
    absolute = resolveInside(root, match.row.filePath);
  } catch {
    summary.invalid.push(`${label}: file_path escapes the applicants folder`);
    continue;
  }
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    summary.missing.push(`${label}: ${match.row.filePath}`);
    continue;
  }

  const bytes = readFileSync(absolute);
  const fileName = sanitizeFilename(path.basename(absolute));
  const checked = validateApplicantUpload({
    filename: fileName,
    declaredMime: "",
    bytes,
    docType: match.docType,
  });
  if (!checked.ok) {
    summary.invalid.push(`${label}: ${checked.error}`);
    continue;
  }
  const stored = existing.filter((document) => document.applicantId === match.applicantId);
  if (isSameStoredDocument(stored, fileName, bytes.byteLength)) {
    summary.skipped += 1;
    console.log(`skip ${label}: ${fileName} is already stored`);
    continue;
  }

  if (dryRun) {
    summary.uploaded += 1;
    console.log(`would upload ${label}: ${match.row.filePath} as ${match.docType} (${match.source})`);
    continue;
  }

  const textPath = path.resolve(root, siblingResumeTextPath(match.row.filePath));
  const extractedText = existsSync(textPath)
    ? readFileSync(textPath, "utf8").trim() || null
    : (await extractResumeText(fileName, bytes)).trim() || null;

  try {
    await db.transaction(async (tx) => {
      await insertApplicantDocument(tx, {
        applicantId: match.applicantId,
        filename: checked.filename,
        mimeType: checked.mimeType,
        bytes,
        docType: match.docType,
        source: match.source,
        uploadedBy: null,
        extractedText,
      });
    });
    existing.push({ applicantId: match.applicantId, fileName: checked.filename, sizeBytes: bytes.byteLength });
    summary.uploaded += 1;
    console.log(`uploaded ${label}: ${fileName}`);
  } catch {
    summary.failed.push(label);
    console.error(`failed ${label}`);
  }
}

console.log("");
console.log(dryRun ? "Dry run. Nothing was uploaded." : "Import finished.");
console.log(`${dryRun ? "Would upload" : "Uploaded"}: ${summary.uploaded}`);
console.log(`Already stored: ${summary.skipped}`);
console.log(`No match: ${summary.noMatch.length}`);
for (const line of summary.noMatch) console.log(`  no match: ${line}`);
console.log(`Ambiguous: ${summary.ambiguous.length}`);
for (const line of summary.ambiguous) console.log(`  ambiguous: ${line}`);
console.log(`Invalid: ${summary.invalid.length}`);
for (const line of summary.invalid) console.log(`  invalid: ${line}`);
console.log(`Missing file: ${summary.missing.length}`);
for (const line of summary.missing) console.log(`  missing: ${line}`);
console.log(`Failed: ${summary.failed.length}`);
for (const line of summary.failed) console.log(`  failed: ${line}`);

await getSql().end({ timeout: 5 });
if (summary.failed.length) process.exit(1);
}

function loadLocalEnv() {
  const file = path.resolve(".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^"|"$/g, "");
  }
}

function resolveInside(rootDir: string, filePath: string) {
  const rootResolved = path.resolve(rootDir);
  const absolute = path.resolve(rootResolved, filePath);
  if (absolute !== rootResolved && !absolute.startsWith(rootResolved + path.sep)) {
    throw new Error("escapes");
  }
  return absolute;
}

