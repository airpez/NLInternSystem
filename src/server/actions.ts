"use server";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { activities, admins, applicants, applications, positions, stages, tracks } from "@/db/schema";
import { isNextLayerEmail, normalizeEmail } from "@/lib/access";
import { mapCsvRows, parseCsv } from "@/lib/csv";
import { parseEmploymentType, positionTab } from "@/lib/employment-type";
import { evaluateRequirements, type ScoringConfig } from "@/lib/scoring";
import { insertRubric, loadRubric } from "@/server/rubric-store";
import { prepareTrack } from "@/lib/tracks";
import { slugify } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth";
import { safeFireEmailEvent } from "@/server/email";
import { importApplicants, type CsvImportSummary } from "@/server/csv-import";
import { createImportLog } from "@/server/import-log";

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changeStageAction(applicationId: string, formData: FormData) {
  const admin = await requireAdmin();
  const stageId = String(formData.get("stageId") ?? "");
  const db = getDb();
  const [current] = await db
    .select({
      stageId: applications.stageId,
      label: stages.label,
      key: stages.key,
      positionSlug: positions.slug,
    })
    .from(applications)
    .innerJoin(stages, eq(applications.stageId, stages.id))
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  const [next] = await db.select().from(stages).where(eq(stages.id, stageId)).limit(1);
  if (!current || !next || current.stageId === next.id) {
    redirect(`/applications/${applicationId}`);
  }
  await db
    .update(applications)
    .set({
      stageId: next.id,
      stageEnteredAt: new Date(),
      lastActivityAt: new Date(),
    })
    .where(eq(applications.id, applicationId));
  await db.insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "stage_change",
    body: `Stage changed from ${current.label} to ${next.label}.`,
    metadata: { fromStage: current.key, toStage: next.key },
  });
  await safeFireEmailEvent("stage_entered", applicationId, admin.id);
  revalidatePath("/applicants");
  revalidatePath(`/positions/${current.positionSlug}`);
  revalidatePath(`/applications/${applicationId}`);
  redirect(`/applications/${applicationId}`);
}

export async function assignOwnerAction(applicationId: string, formData: FormData) {
  const admin = await requireAdmin();
  const ownerId = String(formData.get("ownerId") ?? "");
  const db = getDb();
  const [current] = await db
    .select({ positionSlug: positions.slug })
    .from(applications)
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!current) redirect("/applicants");
  const nextOwner = ownerId
    ? (await db.select().from(admins).where(and(eq(admins.id, ownerId), eq(admins.active, true))).limit(1))[0]
    : null;
  if (ownerId && !nextOwner) redirect(`/applications/${applicationId}`);
  await db
    .update(applications)
    .set({ ownerAdminId: nextOwner?.id ?? null, lastActivityAt: new Date() })
    .where(eq(applications.id, applicationId));
  await db.insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "owner_change",
    body: nextOwner ? `Owner set to ${nextOwner.name}.` : "Owner cleared.",
  });
  revalidatePath("/applicants");
  revalidatePath("/in-process");
  revalidatePath(`/positions/${current.positionSlug}`);
  revalidatePath(`/applications/${applicationId}`);
  redirect(`/applications/${applicationId}?saved=owner`);
}

export async function assignOwnersAction(formData: FormData) {
  const admin = await requireAdmin();
  const ownerId = String(formData.get("ownerId") ?? "");
  const ids = [...new Set(formData.getAll("applicationId").map((value) => String(value)).filter(Boolean))];
  if (!ownerId || ids.length === 0) redirect("/applicants");
  const db = getDb();
  const [nextOwner] = await db
    .select()
    .from(admins)
    .where(and(eq(admins.id, ownerId), eq(admins.active, true)))
    .limit(1);
  if (!nextOwner) redirect("/applicants");
  const currentRows = await db
    .select({ id: applications.id, ownerAdminId: applications.ownerAdminId })
    .from(applications)
    .where(inArray(applications.id, ids));
  for (const row of currentRows) {
    if (row.ownerAdminId === nextOwner.id) continue;
    await db.update(applications).set({ ownerAdminId: nextOwner.id, lastActivityAt: new Date() }).where(eq(applications.id, row.id));
    await db.insert(activities).values({
      applicationId: row.id,
      adminId: admin.id,
      actor: "admin",
      type: "owner_change",
      body: `Owner set to ${nextOwner.name}.`,
    });
  }
  revalidatePath("/applicants");
  revalidatePath("/positions");
  redirect("/applicants");
}

export async function updateNextStepAction(applicationId: string, formData: FormData) {
  const admin = await requireAdmin();
  const nextStep = String(formData.get("nextStep") ?? "").trim();
  const nextStepDue = String(formData.get("nextStepDue") ?? "").trim();
  const db = getDb();
  const [current] = await db
    .select({ applicantId: applications.applicantId })
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!current) redirect("/in-process");
  await db
    .update(applicants)
    .set({ nextStep: nextStep || null, nextStepDue: nextStepDue || null })
    .where(eq(applicants.id, current.applicantId));
  await db.insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "note",
    body: nextStep ? `Reminder set to ${nextStep}${nextStepDue ? `, due ${nextStepDue}` : ""}.` : "Reminder cleared.",
  });
  revalidatePath("/in-process");
  revalidatePath(`/applications/${applicationId}`);
  redirect(`/applications/${applicationId}`);
}

export async function addNoteAction(applicationId: string, formData: FormData) {
  const admin = await requireAdmin();
  const body = String(formData.get("body") ?? "").trim();
  if (!body) redirect(`/applications/${applicationId}`);
  const db = getDb();
  const [current] = await db
    .select({ positionSlug: positions.slug })
    .from(applications)
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!current) redirect("/applicants");
  await db.insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "note",
    body,
  });
  await db
    .update(applications)
    .set({ lastActivityAt: new Date() })
    .where(eq(applications.id, applicationId));
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/applicants");
  redirect(`/applications/${applicationId}`);
}

export async function importCsvAction(
  _previous: CsvImportSummary | null,
  formData: FormData,
): Promise<CsvImportSummary> {
  const admin = await requireAdmin();
  const file = formData.get("file");
  const mappingRaw = String(formData.get("mapping") ?? "{}");
  const defaultPositionId = String(formData.get("positionId") ?? "") || null;
  if (!(file instanceof File)) {
    return emptySummary("Choose a CSV file.");
  }
  let mapping: Record<string, string>;
  try {
    const parsed = JSON.parse(mappingRaw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad mapping");
    mapping = Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
  } catch {
    return emptySummary("Column mapping is invalid.");
  }
  const text = await file.text();
  const table = parseCsv(text);
  const rows = mapCsvRows({ headers: table.headers, rows: table.rows, mapping });
  const summary = await importApplicants({
    rows,
    defaultPositionId,
    adminId: admin.id,
    meta: {
      adminEmail: admin.email,
      fileName: file.name,
      fileSize: file.size,
      headers: table.headers,
      mapping,
    },
  });
  revalidatePath("/applicants");
  revalidatePath("/positions");
  return summary;
}

function emptySummary(error: string): CsvImportSummary {
  const log = createImportLog();
  log.start({ fileName: "unknown", rowCount: 0 });
  log.recordError({ row: 0, field: "file", reason: error });
  log.row(`row 0 key=none action=error field=file reason=${error} us_based=unknown derived=no`);
  return {
    createdApplicants: 0,
    updatedApplicants: 0,
    createdApplications: 0,
    matchedApplications: 0,
    duplicateEmails: [],
    skipped: 0,
    errors: [error],
    debug: log.finish(),
  };
}

export async function renameStageAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const label = String(formData.get("label") ?? "").trim();
  if (!id || !label) redirect("/settings/stages");
  await getDb().update(stages).set({ label }).where(eq(stages.id, id));
  revalidatePath("/settings/stages");
  redirect("/settings/stages");
}

export async function moveStageAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const direction = String(formData.get("direction") ?? "");
  const db = getDb();
  const ordered = await db.select().from(stages).orderBy(asc(stages.sortOrder));
  const index = ordered.findIndex((stage) => stage.id === id);
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || swapWith < 0 || swapWith >= ordered.length) redirect("/settings/stages");
  const current = ordered[index];
  const other = ordered[swapWith];
  await db.transaction(async (tx) => {
    await tx.update(stages).set({ sortOrder: -1 }).where(eq(stages.id, current.id));
    await tx.update(stages).set({ sortOrder: current.sortOrder }).where(eq(stages.id, other.id));
    await tx.update(stages).set({ sortOrder: other.sortOrder }).where(eq(stages.id, current.id));
  });
  revalidatePath("/settings/stages");
  redirect("/settings/stages");
}

export async function addStageAction(formData: FormData) {
  await requireAdmin();
  const label = String(formData.get("label") ?? "").trim();
  if (!label) redirect("/settings/stages");
  const db = getDb();
  const ordered = await db.select().from(stages).orderBy(asc(stages.sortOrder));
  const base = slugify(label);
  let key = base;
  let suffix = 2;
  const keys = new Set(ordered.map((stage) => stage.key));
  while (keys.has(key)) {
    key = `${base}-${suffix}`;
    suffix += 1;
  }
  const sortOrder = (ordered.at(-1)?.sortOrder ?? 0) + 10;
  await db.insert(stages).values({ key, label, sortOrder });
  revalidatePath("/settings/stages");
  redirect("/settings/stages");
}

export async function deleteStageAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [stage] = await db.select().from(stages).where(eq(stages.id, id)).limit(1);
  if (!stage || stage.key === "new") redirect("/settings/stages");
  const [used] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(eq(applications.stageId, id))
    .limit(1);
  if (used) redirect("/settings/stages?error=in-use");
  await db.delete(stages).where(eq(stages.id, id));
  revalidatePath("/settings/stages");
  redirect("/settings/stages");
}

export async function addAdminAction(formData: FormData) {
  await requireAdmin();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const name = String(formData.get("name") ?? "").trim();
  if (!isNextLayerEmail(email) || !name) redirect("/settings/admins?error=invalid");
  await getDb()
    .insert(admins)
    .values({ email, name, active: true })
    .onConflictDoUpdate({
      target: admins.email,
      set: { name, active: true },
    });
  revalidatePath("/settings/admins");
  redirect("/settings/admins");
}

export async function toggleAdminAction(formData: FormData) {
  const current = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id === current.id) redirect("/settings/admins?error=self");
  const db = getDb();
  const [admin] = await db.select().from(admins).where(eq(admins.id, id)).limit(1);
  if (!admin) redirect("/settings/admins");
  await db.update(admins).set({ active: !admin.active }).where(eq(admins.id, id));
  revalidatePath("/settings/admins");
  redirect("/settings/admins");
}

export async function updatePositionFormAction(positionId: string, formData: FormData) {
  await requireAdmin();
  const slug = String(formData.get("slug") ?? "");
  const fieldMap: Record<string, string> = {};
  try {
    const parsed = JSON.parse(String(formData.get("fieldMap") ?? "{}")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("object");
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== "string") throw new Error("string");
      fieldMap[key] = value;
    }
  } catch {
    redirect(`/positions/${slug}?tab=form&error=field-map`);
  }
  let scoringConfig: ScoringConfig = {};
  const scoringText = String(formData.get("scoringConfig") ?? "").trim();
  if (scoringText) {
    try {
      const parsed = JSON.parse(scoringText) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("object");
      scoringConfig = parsed as ScoringConfig;
    } catch {
      redirect(`/positions/${slug}?tab=form&error=scoring`);
    }
  }
  await getDb()
    .update(positions)
    .set({
      formbricksFormId: textOrNull(formData.get("formbricksFormId")),
      publicUrl: textOrNull(formData.get("publicUrl")),
      fieldMap,
      scoringConfig,
    })
    .where(eq(positions.id, positionId));
  if (formData.get("recalculate") === "true") {
    await recalculatePosition(positionId);
  }
  revalidatePath(`/positions/${slug}`);
  revalidatePath("/applicants");
  redirect(`/positions/${slug}?tab=form`);
}

async function recalculatePosition(positionId: string) {
  const db = getDb();
  const [position] = await db.select().from(positions).where(eq(positions.id, positionId)).limit(1);
  if (!position) return;
  const rows = await db
    .select({ id: applications.id, usBased: applicants.usBased })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .where(eq(applications.positionId, positionId));
  for (const row of rows) {
    const result = evaluateRequirements({ usBased: row.usBased, config: position.scoringConfig });
    await db
      .update(applications)
      .set({ meetsRequirements: result.meets, requirementReasons: result.reasons })
      .where(eq(applications.id, row.id));
  }
}

export async function addTrackAction(formData: FormData) {
  await requireAdmin();
  const prepared = prepareTrack(String(formData.get("name") ?? ""));
  if (!prepared.ok) redirect("/settings/tracks?error=invalid");
  const db = getDb();
  const [existing] = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.slug, prepared.slug)).limit(1);
  if (existing) redirect("/settings/tracks?error=exists");
  const [last] = await db.select({ sortOrder: tracks.sortOrder }).from(tracks).orderBy(desc(tracks.sortOrder)).limit(1);
  await db.insert(tracks).values({
    slug: prepared.slug,
    name: prepared.name,
    sortOrder: (last?.sortOrder ?? 0) + 10,
    active: true,
  });
  revalidatePath("/settings/tracks");
  revalidatePath("/positions");
  redirect("/settings/tracks");
}

export async function renameTrackAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (!id || !name) redirect("/settings/tracks?error=invalid");
  await getDb().update(tracks).set({ name }).where(eq(tracks.id, id));
  revalidatePath("/settings/tracks");
  revalidatePath("/positions");
  redirect("/settings/tracks");
}

export async function toggleTrackAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [track] = await db.select().from(tracks).where(eq(tracks.id, id)).limit(1);
  if (!track) redirect("/settings/tracks");
  await db.update(tracks).set({ active: !track.active }).where(eq(tracks.id, id));
  revalidatePath("/settings/tracks");
  revalidatePath("/positions");
  redirect("/settings/tracks");
}

export async function createPositionAction(formData: FormData) {
  const admin = await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  const track = String(formData.get("track") ?? "");
  const slug = slugify(String(formData.get("slug") ?? title));
  const [activeTrack] = track
    ? await getDb()
        .select({ slug: tracks.slug })
        .from(tracks)
        .where(and(eq(tracks.slug, track), eq(tracks.active, true)))
        .limit(1)
    : [];
  const employmentType = parseEmploymentType(String(formData.get("employmentType") ?? "")) ?? "intern";
  if (!title || !activeTrack || !slug) {
    redirect("/positions?error=invalid");
  }
  const [created] = await getDb()
    .insert(positions)
    .values({
      title,
      slug,
      track,
      status: "draft",
      employmentType,
      createdBy: admin.id,
      fieldMap: {},
      scoringConfig: {},
    })
    .returning({ id: positions.id });
  const copyFrom = String(formData.get("copyRubricId") ?? "");
  if (created && copyFrom) {
    const source = await loadRubric(copyFrom);
    if (source) {
      await insertRubric({
        positionId: created.id,
        createdBy: admin.id,
        copiedFromId: source.id,
        draft: { title: `Copy of ${source.title}`, factors: source.factors, rules: source.rules },
      });
    }
  }
  revalidatePath("/positions");
  redirect(`/positions/${slug}?tab=form`);
}

export async function updateEmploymentTypeAction(positionId: string, formData: FormData) {
  await requireAdmin();
  const employmentType = parseEmploymentType(String(formData.get("employmentType") ?? ""));
  const slug = String(formData.get("slug") ?? "");
  const tab = positionTab(String(formData.get("tab") ?? ""));
  if (!employmentType || !slug) redirect("/positions");
  await getDb().update(positions).set({ employmentType, updatedAt: new Date() }).where(eq(positions.id, positionId));
  revalidatePath("/positions");
  revalidatePath(`/positions/${slug}`);
  redirect(`/positions/${slug}?tab=${tab}`);
}

function textOrNull(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text.length ? text : null;
}
