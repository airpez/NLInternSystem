import { asc, desc, eq, inArray, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  activities,
  admins,
  applicantDocuments,
  importRuns,
  applicants,
  applications,
  emailRules,
  emailTemplates,
  positions,
  rubrics,
  stages,
  tracks,
} from "@/db/schema";
import { normalizeEmail } from "@/lib/access";
import { listScoreView, type ListScoreKind } from "@/lib/list-score";
import type { RubricRules } from "@/lib/rubric";
import { readSnapshot } from "@/lib/rubric-score";
import { isHighScore } from "@/lib/dashboard";
import { IN_PROCESS_STAGE_KEYS, inProcessStageLabel, isInProcess, sortInProcess } from "@/lib/in-process";
import { readNotifyThresholds } from "@/server/notify-threshold";

export async function findAdminByEmail(email: string) {
  const [admin] = await getDb()
    .select()
    .from(admins)
    .where(eq(admins.email, normalizeEmail(email)))
    .limit(1);
  return admin ?? null;
}

export async function listStages() {
  return getDb().select().from(stages).orderBy(asc(stages.sortOrder));
}

export async function listActiveAdmins() {
  return getDb().select().from(admins).where(eq(admins.active, true)).orderBy(asc(admins.name));
}

export async function listAllAdmins() {
  return getDb().select().from(admins).orderBy(asc(admins.name));
}

export type ApplicantTableRow = {
  applicationId: string;
  name: string;
  email: string | null;
  school: string | null;
  city: string | null;
  state: string | null;
  basedIn: string | null;
  usBased: boolean | null;
  stage: string;
  stageId: string;
  owner: string | null;
  ownerId: string | null;
  autoScore: string | null;
  reviewerScore: string | null;
  totalScore: string | null;
  scoreTier: string | null;
  scoreKind: ListScoreKind;
  scoreText: string;
  scoreSort: number | null;
  aiSuggested: boolean;
  missingFactors: number;
  rubricId: string | null;
  tieBreak: (number | string | null)[];
  appliedDate: string | null;
  lastActivityAt: string;
  daysInStage: number;
  meetsRequirements: boolean;
  reasons: string[];
  positionTitle: string;
  positionSlug: string;
  positionId: string;
  stageKey: string;
  createdAt: string;
  meetsHighScore: boolean;
  nextStep: string | null;
  nextStepDue: string | null;
};

export async function listApplications(positionSlug?: string): Promise<ApplicantTableRow[]> {
  const db = getDb();
  const filters = positionSlug ? eq(positions.slug, positionSlug) : undefined;
  const scoring = await scoringLookup();
  const thresholds = await readNotifyThresholds();
  const rows = await db
    .select({
      applicationId: applications.id,
      name: applicants.name,
      email: applicants.email,
      school: applicants.school,
      city: applicants.city,
      state: applicants.state,
      basedIn: applicants.basedIn,
      usBased: applicants.usBased,
      nextStep: applicants.nextStep,
      nextStepDue: applicants.nextStepDue,
      stage: stages.label,
      stageKey: stages.key,
      stageId: stages.id,
      owner: admins.name,
      ownerId: applications.ownerAdminId,
      autoScore: applications.autoScore,
      reviewerScore: applications.reviewerScore,
      totalScore: applications.totalScore,
      scoreTier: applications.scoreTier,
      appliedDate: applicants.appliedDate,
      scoreBreakdown: applications.scoreBreakdown,
      lastActivityAt: applications.lastActivityAt,
      createdAt: applications.createdAt,
      daysInStage: sql<number>`floor(extract(epoch from (now() - ${applications.stageEnteredAt})) / 86400)::int`,
      meetsRequirements: applications.meetsRequirements,
      reasons: applications.requirementReasons,
      positionTitle: positions.title,
      positionSlug: positions.slug,
      positionId: positions.id,
    })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .innerJoin(stages, eq(applications.stageId, stages.id))
    .leftJoin(admins, eq(applications.ownerAdminId, admins.id))
    .where(filters)
    .orderBy(desc(applications.meetsRequirements), desc(applications.lastActivityAt));

  return rows.map(({ scoreBreakdown, ...row }) => {
    const snapshot = readSnapshot(scoreBreakdown);
    const score = listScoreView(snapshot, rulesFor(scoring, snapshot?.rubricId, row.positionId));
    return {
      ...row,
      scoreTier: row.scoreTier,
      scoreKind: score.kind,
      scoreText: score.text,
      scoreSort: score.sortTotal,
      aiSuggested: score.aiSuggested,
      missingFactors: score.missing,
      rubricId: scoring.rubricIds.get(row.positionId) ?? null,
      tieBreak: snapshot?.tieBreak ?? [],
      stageKey: row.stageKey,
      createdAt: row.createdAt.toISOString(),
      meetsHighScore: isHighScore(score.sortTotal, thresholds.get(row.positionId)),
      lastActivityAt: row.lastActivityAt.toISOString(),
      daysInStage: Math.max(0, Number(row.daysInStage) || 0),
      reasons: row.reasons ?? [],
    };
  });
}

export async function listInProcess() {
  const scoring = await scoringLookup();
  const rows = await getDb()
    .select({
      applicationId: applications.id,
      name: applicants.name,
      positionTitle: positions.title,
      positionSlug: positions.slug,
      positionId: positions.id,
      stage: stages.label,
      stageKey: stages.key,
      owner: admins.name,
      nextStep: applicants.nextStep,
      nextStepDue: applicants.nextStepDue,
      totalScore: applications.totalScore,
      scoreBreakdown: applications.scoreBreakdown,
      usBased: applicants.usBased,
      daysInStage: sql<number>`floor(extract(epoch from (now() - coalesce((select max(created_at) from activities where application_id = ${applications.id} and type = 'stage_change'), ${applications.createdAt}))) / 86400)::int`,
    })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .innerJoin(stages, eq(applications.stageId, stages.id))
    .leftJoin(admins, eq(applications.ownerAdminId, admins.id))
    .where(inArray(stages.key, [...IN_PROCESS_STAGE_KEYS]));

  return sortInProcess(
    rows.filter((row) => isInProcess(row)).map((row) => {
      const snapshot = readSnapshot(row.scoreBreakdown);
      const score = listScoreView(snapshot, rulesFor(scoring, snapshot?.rubricId, row.positionId));
      return {
        applicationId: row.applicationId,
        name: row.name,
        positionTitle: row.positionTitle,
        positionSlug: row.positionSlug,
        stage: inProcessStageLabel(row.stageKey, row.stage),
        stageKey: row.stageKey,
        usBased: row.usBased,
        owner: row.owner,
        nextStep: row.nextStep,
        nextStepDue: row.nextStepDue,
        totalScore: row.totalScore,
        scoreKind: score.kind,
        scoreText: score.text,
        scoreSort: score.sortTotal,
        aiSuggested: score.aiSuggested,
        missingFactors: score.missing,
        rubricId: scoring.rubricIds.get(row.positionId) ?? null,
        daysInStage: Math.max(0, Number(row.daysInStage) || 0),
      };
    }),
  );
}

/** Draft first, then an approved rubric. Archived rubrics are not offered for new scoring. */
async function scoringLookup() {
  const rows = await getDb()
    .select({
      id: rubrics.id,
      positionId: rubrics.positionId,
      status: rubrics.status,
      version: rubrics.version,
      rules: rubrics.rules,
    })
    .from(rubrics);
  const best = new Map<string, { id: string; rank: number; version: number }>();
  const rulesById = new Map<string, RubricRules>();
  for (const row of rows) {
    rulesById.set(row.id, row.rules);
    if (row.status !== "draft" && row.status !== "approved") continue;
    const rank = row.status === "draft" ? 2 : 1;
    const current = best.get(row.positionId);
    if (!current || rank > current.rank || (rank === current.rank && row.version > current.version)) {
      best.set(row.positionId, { id: row.id, rank, version: row.version });
    }
  }
  return {
    rubricIds: new Map([...best].map(([positionId, value]) => [positionId, value.id])),
    rulesById,
  };
}

function rulesFor(
  scoring: Awaited<ReturnType<typeof scoringLookup>>,
  snapshotRubricId: string | undefined,
  positionId: string,
) {
  if (snapshotRubricId && scoring.rulesById.has(snapshotRubricId)) return scoring.rulesById.get(snapshotRubricId) ?? null;
  const current = scoring.rubricIds.get(positionId);
  return current ? scoring.rulesById.get(current) ?? null : null;
}

export async function listEmailSettings() {
  const db = getDb();
  const templateRows = await db.select().from(emailTemplates).orderBy(asc(emailTemplates.key));
  const ruleRows = await db
    .select({
      id: emailRules.id,
      templateId: emailRules.templateId,
      event: emailRules.event,
      stageId: emailRules.stageId,
      trackSlug: emailRules.trackSlug,
      active: emailRules.active,
      stageLabel: stages.label,
    })
    .from(emailRules)
    .leftJoin(stages, eq(emailRules.stageId, stages.id))
    .orderBy(asc(emailRules.event));
  return templateRows.map((template) => ({
    ...template,
    rules: ruleRows.filter((rule) => rule.templateId === template.id),
  }));
}

export async function listTracks() {
  return getDb().select().from(tracks).orderBy(asc(tracks.sortOrder), asc(tracks.name));
}

export async function listActiveTracks() {
  return getDb()
    .select()
    .from(tracks)
    .where(eq(tracks.active, true))
    .orderBy(asc(tracks.sortOrder), asc(tracks.name));
}

export async function getPositionBySlug(slug: string) {
  const [position] = await getDb()
    .select({
      id: positions.id,
      slug: positions.slug,
      title: positions.title,
      track: positions.track,
      trackName: tracks.name,
      description: positions.description,
      locationNote: positions.locationNote,
      startDate: positions.startDate,
      length: positions.length,
      status: positions.status,
      employmentType: positions.employmentType,
      formbricksFormId: positions.formbricksFormId,
      publicUrl: positions.publicUrl,
      fieldMap: positions.fieldMap,
      scoringConfig: positions.scoringConfig,
      createdBy: positions.createdBy,
      createdAt: positions.createdAt,
      updatedAt: positions.updatedAt,
    })
    .from(positions)
    .leftJoin(tracks, eq(positions.track, tracks.slug))
    .where(eq(positions.slug, slug))
    .limit(1);
  return position ?? null;
}

export async function listPositions() {
  const db = getDb();
  const positionRows = await db
    .select({
      position: positions,
      trackName: tracks.name,
    })
    .from(positions)
    .leftJoin(tracks, eq(positions.track, tracks.slug))
    .orderBy(asc(positions.title));
  const counts = await db
    .select({
      positionId: applications.positionId,
    })
    .from(applications);
  const totals = new Map<string, number>();
  for (const row of counts) {
    totals.set(row.positionId, (totals.get(row.positionId) ?? 0) + 1);
  }
  return positionRows.map(({ position, trackName }) => ({
    ...position,
    trackName,
    applicantCount: totals.get(position.id) ?? 0,
  }));
}

export async function getApplicationDetail(id: string) {
  const db = getDb();
  const [row] = await db
    .select({
      application: applications,
      applicant: applicants,
      position: positions,
      stage: stages,
      ownerName: admins.name,
    })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .innerJoin(stages, eq(applications.stageId, stages.id))
    .leftJoin(admins, eq(applications.ownerAdminId, admins.id))
    .where(eq(applications.id, id))
    .limit(1);
  if (!row) return null;

  const documents = await db
    .select({
      id: applicantDocuments.id,
      fileName: applicantDocuments.fileName,
      mimeType: applicantDocuments.mimeType,
      sizeBytes: applicantDocuments.sizeBytes,
      docType: applicantDocuments.docType,
      createdAt: applicantDocuments.createdAt,
    })
    .from(applicantDocuments)
    .where(eq(applicantDocuments.applicantId, row.applicant.id))
    .orderBy(desc(applicantDocuments.createdAt));

  const timeline = await db
    .select({
      id: activities.id,
      type: activities.type,
      actor: activities.actor,
      body: activities.body,
      metadata: activities.metadata,
      createdAt: activities.createdAt,
      adminName: admins.name,
    })
    .from(activities)
    .leftJoin(admins, eq(activities.adminId, admins.id))
    .where(eq(activities.applicationId, id))
    .orderBy(desc(activities.createdAt));

  const [days] = await db
    .select({
      daysInStage: sql<number>`floor(extract(epoch from (now() - ${applications.stageEnteredAt})) / 86400)::int`,
    })
    .from(applications)
    .where(eq(applications.id, id))
    .limit(1);

  return {
    ...row,
    daysInStage: Math.max(0, Number(days?.daysInStage) || 0),
    timeline,
    documents,
  };
}

export async function listImportRuns() {
  try {
    const runs = await getDb().select().from(importRuns).orderBy(desc(importRuns.startedAt)).limit(20);
    return { available: true as const, runs };
  } catch (error) {
    if (isMissingImportRuns(error)) return { available: false as const, runs: [] };
    throw error;
  }
}

function isMissingImportRuns(error: unknown) {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current === "object" && current && "code" in current) parts.push(String(current.code));
    if (current instanceof Error) {
      parts.push(current.message);
      current = current.cause;
      continue;
    }
    parts.push(String(current));
    break;
  }
  const text = parts.join(" ");
  return text.includes("42P01") || (text.includes("import_runs") && text.includes("does not exist"));
}
