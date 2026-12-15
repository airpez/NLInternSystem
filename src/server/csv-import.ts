import { and, eq } from "drizzle-orm";

import { getDb, type DatabaseTransaction } from "@/db";
import { activities, applicants, applications, importRuns, positions, stages } from "@/db/schema";
import { applicantDedupeKey, rowFieldErrors } from "@/lib/applicant-fields";
import { dedupeApplicants, partitionImportRows } from "@/lib/csv";
import type { MappedApplicant } from "@/lib/map-answers";
import { evaluateRequirements } from "@/lib/scoring";
import {
  changedFieldNames,
  createImportLog,
  fieldErrorDetail,
  redactImportText,
  usBasedLogValue,
  type ImportDebugSummary,
} from "@/server/import-log";
import { findApplicantMatch, upsertApplicant } from "@/server/intake";

export type CsvImportSummary = {
  createdApplicants: number;
  updatedApplicants: number;
  createdApplications: number;
  matchedApplications: number;
  duplicateEmails: string[];
  skipped: number;
  errors: string[];
  debug: ImportDebugSummary;
};

export async function importApplicants(input: {
  rows: MappedApplicant[];
  defaultPositionId: string | null;
  adminId: string;
  meta?: {
    adminEmail?: string;
    fileName?: string;
    fileSize?: number;
    headers?: string[];
    mapping?: Record<string, string>;
  };
}): Promise<CsvImportSummary> {
  const log = createImportLog();
  log.start({
    adminEmail: input.meta?.adminEmail,
    fileName: input.meta?.fileName,
    fileSize: input.meta?.fileSize,
    rowCount: input.rows.length,
  });
  if (input.meta?.headers && input.meta.mapping) log.mapping(input.meta.headers, input.meta.mapping);
  const checked = partitionImportRows(input.rows);
  const deduped = dedupeApplicants(checked.valid);
  const summary: CsvImportSummary = {
    createdApplicants: 0,
    updatedApplicants: 0,
    createdApplications: 0,
    matchedApplications: 0,
    duplicateEmails: deduped.duplicateEmails,
    skipped: deduped.skipped,
    errors: checked.errors,
    debug: unfinishedDebug(log.id),
  };
  logRowOutcomes(log, input.rows);

  const db = getDb();
  const stageRows = await db.select().from(stages);
  const positionRows = await db.select().from(positions);
  const stageByKey = new Map(stageRows.map((stage) => [stage.key, stage]));
  const stageByLabel = new Map(stageRows.map((stage) => [stage.label.toLowerCase(), stage]));
  const positionBySlug = new Map(positionRows.map((position) => [position.slug, position]));
  const positionById = new Map(positionRows.map((position) => [position.id, position]));
  const newStage = stageByKey.get("new");
  if (!newStage) {
    summary.errors.push("The New stage is missing.");
    summary.debug = log.finish();
    await storeImportRun(input.adminId, summary.debug);
    return summary;
  }

  for (const row of deduped.rows) {
    const position =
      (row.positionSlug ? positionBySlug.get(row.positionSlug) : undefined) ??
      (input.defaultPositionId ? positionById.get(input.defaultPositionId) : undefined);
    const key = applicantDedupeKey(row) ?? "none";
    const rowNumber = firstRowNumber(input.rows, key);
    const usBased = usBasedDetail(row);
    if (!position) {
      summary.errors.push(`${rowLabel(row)}: no matching position.`);
      log.row(`row ${rowNumber} key=${key} action=error field=position reason=no matching position ${usBased}`);
      log.recordError({ row: rowNumber, field: "position", reason: "no matching position" });
      continue;
    }
    const stage =
      (row.stageKey ? stageByKey.get(row.stageKey) ?? stageByLabel.get(row.stageKey.toLowerCase()) : undefined) ??
      newStage;

    try {
      await db.transaction(async (tx) => {
        const outcome = await writeRow(tx, {
          row,
          position,
          stageId: stage.id,
          adminId: input.adminId,
        });
        if (outcome.createdApplicant) {
          summary.createdApplicants += 1;
          log.recordCreated();
          log.row(`row ${rowNumber} key=${key} action=created ${usBased}`);
        } else {
          summary.updatedApplicants += 1;
          log.recordUpdated();
          log.row(`row ${rowNumber} key=${key} action=updated changed=${outcome.changed.join(",") || "none"} ${usBased}`);
        }
        if (outcome.createdApplication) summary.createdApplications += 1;
        else summary.matchedApplications += 1;
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "import failed";
      summary.errors.push(`${rowLabel(row)}: ${reason}`);
      log.row(`row ${rowNumber} key=${key} action=error field=row reason=${reason} ${usBased}`);
      log.recordError({ row: rowNumber, field: "row", reason });
    }
  }

  summary.debug = log.finish();
  await storeImportRun(input.adminId, summary.debug);
  return summary;
}

async function writeRow(
  tx: DatabaseTransaction,
  input: {
    row: MappedApplicant;
    position: typeof positions.$inferSelect;
    stageId: string;
    adminId: string;
  },
) {
  const prior = await findApplicantMatch(tx, input.row);
  const changed = prior ? changedFieldNames(prior, input.row) : [];
  const applicantId = (await upsertApplicant(tx, input.row, "csv_import")).id;
  const [saved] = await tx
    .select({ usBased: applicants.usBased })
    .from(applicants)
    .where(eq(applicants.id, applicantId))
    .limit(1);
  const requirements = evaluateRequirements({
    usBased: saved?.usBased ?? null,
    config: input.position.scoringConfig,
  });

  const [application] = await tx
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.applicantId, applicantId), eq(applications.positionId, input.position.id)))
    .limit(1);

  if (application) {
    await tx
      .update(applications)
      .set({
        meetsRequirements: requirements.meets,
        requirementReasons: requirements.reasons,
      })
      .where(eq(applications.id, application.id));
    return { createdApplicant: !prior, createdApplication: false, changed };
  }

  const [created] = await tx
    .insert(applications)
    .values({
      applicantId,
      positionId: input.position.id,
      answers: input.row.answers,
      stageId: input.stageId,
      meetsRequirements: requirements.meets,
      requirementReasons: requirements.reasons,
    })
    .returning({ id: applications.id });

  await tx.insert(activities).values({
    applicationId: created.id,
    adminId: input.adminId,
    actor: "admin",
    type: "import",
    body: "Imported from CSV.",
    metadata: { email: input.row.email },
  });
  // Do not fire form_submitted. CSV rows are existing applicants and must not get confirmation email.

  if (input.row.note) {
    await tx.insert(activities).values({
      applicationId: created.id,
      adminId: input.adminId,
      actor: "admin",
      type: "note",
      body: input.row.note,
      metadata: { source: "csv_import" },
    });
  }

  return { createdApplicant: !prior, createdApplication: true, changed };
}

function unfinishedDebug(id: string): ImportDebugSummary {
  const now = new Date().toISOString();
  return {
    id,
    startedAt: now,
    finishedAt: now,
    durationMs: 0,
    fileName: "",
    fileSize: 0,
    rowCount: 0,
    adminEmail: "",
    counts: { created: 0, updated: 0, skipped: 0, error: 0 },
    ignoredHeaders: [],
    missingFields: [],
    errors: [],
  };
}

function logRowOutcomes(log: ReturnType<typeof createImportLog>, rows: MappedApplicant[]) {
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const key = applicantDedupeKey(row) ?? "none";
    const usBased = usBasedDetail(row);
    const issues = rowFieldErrors(row);
    if (issues.length) {
      const details = issues.map(fieldErrorDetail);
      log.row(
        `row ${rowNumber} key=${key} action=error ${details.map((detail) => `field=${detail.field} reason=${detail.reason}`).join("; ")} ${usBased}`,
      );
      log.recordError({
        row: rowNumber,
        field: details[0]?.field ?? "row",
        reason: details.map((detail) => detail.reason).join("; "),
      });
      return;
    }
    if (!row.name?.trim() || key === "none") {
      log.row(`row ${rowNumber} key=${key} action=skipped reason=missing name ${usBased}`);
      log.recordSkipped();
      return;
    }
    const earlier = seen.get(key);
    if (earlier) {
      log.row(`row ${rowNumber} key=${key} action=skipped reason=collapsed into row ${earlier} ${usBased}`);
      log.recordSkipped();
      return;
    }
    seen.set(key, rowNumber);
  });
}

function firstRowNumber(rows: MappedApplicant[], key: string) {
  const index = rows.findIndex((row) => (applicantDedupeKey(row) ?? "none") === key);
  return index >= 0 ? index + 2 : 0;
}

function usBasedDetail(row: MappedApplicant) {
  return `us_based=${usBasedLogValue(row.usBased)} derived=${row.usBasedProvided === "blank" ? "yes" : "no"}`;
}

async function storeImportRun(adminId: string, debug: ImportDebugSummary) {
  try {
    await getDb().insert(importRuns).values({
      id: debug.id,
      adminId,
      adminEmail: debug.adminEmail || null,
      fileName: debug.fileName || null,
      rowCount: debug.rowCount,
      counts: debug.counts,
      errors: debug.errors,
      startedAt: new Date(debug.startedAt),
      finishedAt: new Date(debug.finishedAt),
    });
  } catch {
    console.log(redactImportText(`[import ${debug.id}] warning import_runs table is not available; import continued`));
  }
}

function rowLabel(row: MappedApplicant) {
  return row.email || row.name || "row";
}
