import { and, eq } from "drizzle-orm";

import { getDb, type DatabaseTransaction } from "@/db";
import { activities, applicants, applications, positions, stages } from "@/db/schema";
import { dedupeApplicants, partitionImportRows } from "@/lib/csv";
import type { MappedApplicant } from "@/lib/map-answers";
import { evaluateRequirements } from "@/lib/scoring";
import { findApplicantMatch, upsertApplicant } from "@/server/intake";

export type CsvImportSummary = {
  createdApplicants: number;
  updatedApplicants: number;
  createdApplications: number;
  matchedApplications: number;
  duplicateEmails: string[];
  skipped: number;
  errors: string[];
};

export async function importApplicants(input: {
  rows: MappedApplicant[];
  defaultPositionId: string | null;
  adminId: string;
}): Promise<CsvImportSummary> {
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
  };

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
    return summary;
  }

  for (const row of deduped.rows) {
    const position =
      (row.positionSlug ? positionBySlug.get(row.positionSlug) : undefined) ??
      (input.defaultPositionId ? positionById.get(input.defaultPositionId) : undefined);
    if (!position) {
      summary.errors.push(`${rowLabel(row)}: no matching position.`);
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
        if (outcome.createdApplicant) summary.createdApplicants += 1;
        else summary.updatedApplicants += 1;
        if (outcome.createdApplication) summary.createdApplications += 1;
        else summary.matchedApplications += 1;
      });
    } catch (error) {
      summary.errors.push(`${rowLabel(row)}: ${error instanceof Error ? error.message : "import failed"}`);
    }
  }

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
    return { createdApplicant: !prior, createdApplication: false };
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

  return { createdApplicant: !prior, createdApplication: true };
}

function rowLabel(row: MappedApplicant) {
  return row.email || row.name || "row";
}
