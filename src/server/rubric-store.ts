import { asc, desc, eq, inArray, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { applicantDocuments, applicants, applications, positions, rubricFactors, rubrics } from "@/db/schema";
import {
  normalizeFactor,
  parseRubricDraft,
  type FactorDef,
  type FactorStyle,
  type RubricDraft,
  type RubricRules,
  type RubricStatus,
} from "@/lib/rubric";
import { combineDocumentText, picksFromSnapshot, readSnapshot, scoreRubric, tierLabel, type ScoreSnapshot, type ScoreSubject } from "@/lib/rubric-score";

export type StoredRubric = {
  id: string;
  positionId: string;
  version: number;
  title: string;
  status: RubricStatus;
  rules: RubricRules;
  factors: FactorDef[];
};

function factorDefinition(factor: FactorDef) {
  return {
    levels: factor.levels,
    areas: factor.areas,
    countPoints: factor.countPoints,
    parts: factor.parts,
    aiPrompt: factor.aiPrompt ?? "",
  };
}

export function factorFromRow(row: {
  key: string;
  name: string;
  maxPoints: number;
  whyItMatters: string;
  sortOrder: number;
  style: string;
  definition: Partial<FactorDef>;
}): FactorDef {
  return normalizeFactor(
    {
      key: row.key,
      name: row.name,
      maxPoints: row.maxPoints,
      why: row.whyItMatters,
      sortOrder: row.sortOrder,
      style: row.style as FactorStyle,
      levels: row.definition.levels,
      areas: row.definition.areas,
      countPoints: row.definition.countPoints,
      parts: row.definition.parts,
      aiPrompt: typeof row.definition.aiPrompt === "string" ? row.definition.aiPrompt : "",
    },
    row.sortOrder,
  );
}

export async function listPositionRubrics(positionId: string): Promise<StoredRubric[]> {
  const db = getDb();
  const rows = await db.select().from(rubrics).where(eq(rubrics.positionId, positionId)).orderBy(desc(rubrics.version));
  if (!rows.length) return [];
  const all = await db.select().from(rubricFactors).where(inArray(rubricFactors.rubricId, rows.map((row) => row.id)));
  return rows.map((row) => ({
    id: row.id,
    positionId: row.positionId,
    version: row.version,
    title: row.title,
    status: row.status as RubricStatus,
    rules: row.rules,
    factors: all
      .filter((factor) => factor.rubricId === row.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(factorFromRow),
  }));
}

export async function listRubricChoices() {
  const db = getDb();
  return db
    .select({
      id: rubrics.id,
      title: rubrics.title,
      status: rubrics.status,
      version: rubrics.version,
      positionTitle: positions.title,
      positionSlug: positions.slug,
    })
    .from(rubrics)
    .innerJoin(positions, eq(rubrics.positionId, positions.id))
    .orderBy(asc(positions.title), desc(rubrics.version));
}

export async function editableRubric(rubricsForPosition: StoredRubric[]) {
  return (
    rubricsForPosition.find((rubric) => rubric.status === "draft") ??
    rubricsForPosition.find((rubric) => rubric.status === "approved") ??
    rubricsForPosition[0] ??
    null
  );
}

export async function replaceDraft(rubricId: string, draft: RubricDraft) {
  const db = getDb();
  const [current] = await db.select().from(rubrics).where(eq(rubrics.id, rubricId)).limit(1);
  if (!current || current.status !== "draft") return null;
  const parsed = parseRubricDraft(draft);
  if (!parsed) return null;
  await db.transaction(async (tx) => {
    await tx
      .update(rubrics)
      .set({ title: parsed.title, rules: parsed.rules, updatedAt: new Date() })
      .where(eq(rubrics.id, rubricId));
    await tx.delete(rubricFactors).where(eq(rubricFactors.rubricId, rubricId));
    if (parsed.factors.length) {
      await tx.insert(rubricFactors).values(
        parsed.factors.map((factor, index) => ({
          rubricId,
          sortOrder: index,
          key: factor.key,
          name: factor.name,
          maxPoints: factor.maxPoints,
          whyItMatters: factor.why,
          style: factor.style,
          definition: factorDefinition(factor),
        })),
      );
    }
  });
  return rubricId;
}

export async function insertRubric(input: {
  positionId: string;
  draft: RubricDraft;
  status?: RubricStatus;
  copiedFromId?: string | null;
  createdBy?: string | null;
}) {
  const db = getDb();
  const parsed = parseRubricDraft(input.draft);
  if (!parsed) return null;
  const [versionRow] = await db
    .select({ version: sql<number>`coalesce(max(${rubrics.version}), 0)::int` })
    .from(rubrics)
    .where(eq(rubrics.positionId, input.positionId));
  const version = Number(versionRow?.version ?? 0) + 1;
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(rubrics)
      .values({
        positionId: input.positionId,
        version,
        title: parsed.title,
        status: input.status ?? "draft",
        rules: parsed.rules,
        copiedFromId: input.copiedFromId ?? null,
        createdBy: input.createdBy ?? null,
      })
      .returning({ id: rubrics.id });
    if (parsed.factors.length) {
      await tx.insert(rubricFactors).values(
        parsed.factors.map((factor, index) => ({
          rubricId: created.id,
          sortOrder: index,
          key: factor.key,
          name: factor.name,
          maxPoints: factor.maxPoints,
          whyItMatters: factor.why,
          style: factor.style,
          definition: factorDefinition(factor),
        })),
      );
    }
    return created.id;
  });
}

export async function loadRubric(id: string): Promise<StoredRubric | null> {
  const db = getDb();
  const [row] = await db.select().from(rubrics).where(eq(rubrics.id, id)).limit(1);
  if (!row) return null;
  const factors = await db.select().from(rubricFactors).where(eq(rubricFactors.rubricId, id)).orderBy(asc(rubricFactors.sortOrder));
  return {
    id: row.id,
    positionId: row.positionId,
    version: row.version,
    title: row.title,
    status: row.status as RubricStatus,
    rules: row.rules,
    factors: factors.map(factorFromRow),
  };
}

export function buildSubject(input: {
  answers: Record<string, unknown>;
  applicant: typeof applicants.$inferSelect;
  resumeText: string | null;
  documents?: { extractedText: string | null }[];
  hasResumeFile: boolean;
}): ScoreSubject {
  return {
    answers: input.answers ?? {},
    resumeText: combineDocumentText(input.resumeText, input.documents ?? []),
    hasResumeFile: input.hasResumeFile,
    appliedAt: input.applicant.appliedDate ?? null,
    applicant: {
      usBased: input.applicant.usBased,
      school: input.applicant.school,
      yearOrGrad: input.applicant.yearOrGrad,
      major: input.applicant.major,
      basedIn: input.applicant.basedIn,
      keySkills: input.applicant.keySkills,
      notableWork: input.applicant.notableWork,
      resumeAttached: input.applicant.resumeAttached,
      whyThisScore: input.applicant.whyThisScore,
      emailText: input.applicant.emailText,
      gradDate: input.applicant.gradDate,
      name: input.applicant.name,
    },
  };
}

export async function subjectsForPosition(positionId: string) {
  const db = getDb();
  const rows = await db
    .select({ application: applications, applicant: applicants })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .where(eq(applications.positionId, positionId))
    .orderBy(asc(applicants.name));
  const ids = rows.map((row) => row.applicant.id);
  const documents = ids.length
    ? await db.select().from(applicantDocuments).where(inArray(applicantDocuments.applicantId, ids))
    : [];
  return rows.map((row) => {
    const docs = documents.filter((document) => document.applicantId === row.applicant.id);
    const hasResumeFile = Boolean(row.applicant.resumePath) || docs.some((document) => document.docType === "resume");
    return {
      applicationId: row.application.id,
      name: row.applicant.name,
      snapshot: readSnapshot(row.application.scoreBreakdown),
      subject: buildSubject({
        answers: row.application.answers ?? {},
        applicant: row.applicant,
        resumeText: row.applicant.resumeText,
        documents: docs,
        hasResumeFile,
      }),
    };
  });
}

export function scoreWithRubric(rubric: StoredRubric, subject: ScoreSubject, previous: ScoreSnapshot | null) {
  return scoreRubric({
    rubric: { ...rubric, title: rubric.title, factors: rubric.factors, rules: rubric.rules },
    subject,
    picks: picksFromSnapshot(previous),
    previous: previous ? { total: previous.total, tier: tierLabel(previous) } : { total: null, tier: null },
  });
}

export async function writeScore(applicationId: string, rubric: StoredRubric, snapshot: ScoreSnapshot) {
  const autoValues = snapshot.factors.map((factor) => factor.auto?.points).filter((points): points is number => points != null);
  const autoComplete = snapshot.factors.every((factor) => factor.auto);
  const reviewerUsed = snapshot.factors.some((factor) => factor.reviewer);
  await getDb()
    .update(applications)
    .set({
      rubricId: rubric.id,
      autoScore: autoComplete ? String(autoValues.reduce((sum, points) => sum + points, 0)) : null,
      reviewerScore: reviewerUsed && snapshot.total != null ? String(snapshot.total) : null,
      totalScore: snapshot.total == null ? null : String(snapshot.total),
      scoreTier: snapshot.complete ? tierLabel(snapshot) : "Needs scoring",
      scoreBreakdown: snapshot,
      lastActivityAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(applications.id, applicationId));
}
