"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { activities, applications, positions, rubrics } from "@/db/schema";
import { blankRubric, parseRubricDraft } from "@/lib/rubric";
import { picksFromSnapshot, scoreRubric, tierLabel } from "@/lib/rubric-score";
import { requireAdmin } from "@/server/auth";
import { insertRubric, loadRubric, replaceDraft, subjectsForPosition, writeScore } from "@/server/rubric-store";

export async function saveRubricAction(formData: FormData) {
  await requireAdmin();
  const rubricId = String(formData.get("rubricId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const parsed = parseRubricDraft(safeJson(formData.get("payload")));
  if (!parsed || !rubricId) redirect(`/positions/${slug}?tab=scoring&error=rubric`);
  const saved = await replaceDraft(rubricId, parsed);
  if (!saved) redirect(`/positions/${slug}?tab=scoring&error=rubric-locked`);
  revalidatePath(`/positions/${slug}`);
  redirect(`/positions/${slug}?tab=scoring&saved=rubric`);
}

export async function approveRubricAction(formData: FormData) {
  await requireAdmin();
  const rubricId = String(formData.get("rubricId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const parsed = parseRubricDraft(safeJson(formData.get("payload")));
  const rubric = await loadRubric(rubricId);
  if (!rubric || rubric.status !== "draft" || !parsed) redirect(`/positions/${slug}?tab=scoring&error=rubric`);
  await replaceDraft(rubricId, parsed);
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(rubrics)
      .set({ status: "archived", updatedAt: new Date() })
      .where(and(eq(rubrics.positionId, rubric.positionId), eq(rubrics.status, "approved")));
    await tx.update(rubrics).set({ status: "approved", updatedAt: new Date() }).where(eq(rubrics.id, rubricId));
  });
  revalidatePath(`/positions/${slug}`);
  redirect(`/positions/${slug}?tab=scoring&saved=approved`);
}

export async function createDraftRubricAction(formData: FormData) {
  const admin = await requireAdmin();
  const positionId = String(formData.get("positionId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  if (!positionId) redirect("/positions");
  await insertRubric({ positionId, draft: blankRubric(), createdBy: admin.id });
  revalidatePath(`/positions/${slug}`);
  redirect(`/positions/${slug}?tab=scoring`);
}

export async function copyRubricAction(formData: FormData) {
  const admin = await requireAdmin();
  const sourceId = String(formData.get("sourceId") ?? "");
  const positionId = String(formData.get("positionId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const source = await loadRubric(sourceId);
  if (!source || !positionId) redirect(`/positions/${slug}?tab=scoring&error=rubric`);
  await insertRubric({
    positionId,
    createdBy: admin.id,
    copiedFromId: source.id,
    draft: {
      title: `Copy of ${source.title}`,
      factors: source.factors,
      rules: source.rules,
    },
  });
  revalidatePath(`/positions/${slug}`);
  redirect(`/positions/${slug}?tab=scoring`);
}

export async function rescorePositionAction(formData: FormData) {
  const admin = await requireAdmin();
  const rubricId = String(formData.get("rubricId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const rubric = await loadRubric(rubricId);
  if (!rubric) redirect(`/positions/${slug}?tab=scoring&error=rubric`);
  const people = await subjectsForPosition(rubric.positionId);
  const db = getDb();
  for (const person of people) {
    const snapshot = scoreRubric({
      rubric,
      subject: person.subject,
      picks: picksFromSnapshot(person.snapshot),
      previous: { total: person.snapshot?.total ?? null, tier: person.snapshot ? tierLabel(person.snapshot) : null },
    });
    await writeScore(person.applicationId, rubric, snapshot);
    await db.insert(activities).values({
      applicationId: person.applicationId,
      adminId: admin.id,
      actor: "admin",
      type: "score",
      body: `Re-scored with ${rubric.title} v${rubric.version}. ${snapshot.complete ? `Total ${snapshot.total}, ${tierLabel(snapshot)}.` : "Some factors still need a person."} Stage was not changed.`,
      metadata: { rubricId: rubric.id, version: rubric.version, total: snapshot.total, tier: snapshot.tier },
    });
  }
  revalidatePath("/applicants");
  revalidatePath(`/positions/${slug}`);
  redirect(`/positions/${slug}?tab=scoring&rescored=1`);
}

export async function overrideFactorAction(formData: FormData) {
  const admin = await requireAdmin();
  const applicationId = String(formData.get("applicationId") ?? "");
  const factorKey = String(formData.get("factorKey") ?? "");
  const levelId = String(formData.get("levelId") ?? "");
  const partId = String(formData.get("partId") ?? "");
  const count = formData.get("count");
  const clear = formData.get("clear") === "1";
  const db = getDb();
  const [row] = await db
    .select({ positionId: applications.positionId, slug: positions.slug, breakdown: applications.scoreBreakdown, rubricId: applications.rubricId })
    .from(applications)
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!row) redirect("/applicants");
  const rubric = row.rubricId ? await loadRubric(row.rubricId) : null;
  const active = rubric ?? (await loadRubric(String(formData.get("rubricId") ?? "")));
  if (!active) redirect(`/applications/${applicationId}?error=rubric`);
  const people = await subjectsForPosition(active.positionId);
  const person = people.find((item) => item.applicationId === applicationId);
  if (!person) redirect(`/applications/${applicationId}`);
  const picks = picksFromSnapshot(person.snapshot?.rubricId === active.id ? person.snapshot : null);
  if (clear) {
    delete picks[factorKey];
  } else if (count != null && String(count) !== "") {
    picks[factorKey] = { count: Number(count) };
  } else if (partId) {
    picks[factorKey] = { parts: { ...(picks[factorKey]?.parts ?? {}), [partId]: levelId } };
  } else if (levelId) {
    picks[factorKey] = { levelId };
  }
  const snapshot = scoreRubric({
    rubric: active,
    subject: person.subject,
    picks,
    previous: person.snapshot ? { total: person.snapshot.total, tier: tierLabel(person.snapshot) } : null,
  });
  await writeScore(applicationId, active, snapshot);
  const factor = snapshot.factors.find((item) => item.key === factorKey);
  await db.insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "score",
    body: clear
      ? `Cleared the reviewer choice for ${factor?.name ?? factorKey}. Stage was not changed.`
      : `Set ${factor?.name ?? factorKey} to ${factor?.applied?.label ?? (levelId || String(count ?? ""))}. Stage was not changed.`,
    metadata: { rubricId: active.id, factorKey },
  });
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath(`/positions/${row.slug}`);
  revalidatePath("/applicants");
  redirect(`/applications/${applicationId}`);
}

export async function scoreOneAction(formData: FormData) {
  const admin = await requireAdmin();
  const applicationId = String(formData.get("applicationId") ?? "");
  const rubricId = String(formData.get("rubricId") ?? "");
  const rubric = await loadRubric(rubricId);
  if (!rubric) redirect(`/applications/${applicationId}?error=rubric`);
  const people = await subjectsForPosition(rubric.positionId);
  const person = people.find((item) => item.applicationId === applicationId);
  if (!person) redirect(`/applications/${applicationId}`);
  const snapshot = scoreRubric({
    rubric,
    subject: person.subject,
    picks: picksFromSnapshot(person.snapshot),
    previous: person.snapshot ? { total: person.snapshot.total, tier: tierLabel(person.snapshot) } : null,
  });
  await writeScore(applicationId, rubric, snapshot);
  await getDb().insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "score",
    body: `Scored with ${rubric.title} v${rubric.version}. Stage was not changed.`,
    metadata: { rubricId: rubric.id, total: snapshot.total, tier: snapshot.tier },
  });
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/applicants");
  redirect(`/applications/${applicationId}`);
}

function safeJson(value: FormDataEntryValue | null) {
  try {
    return JSON.parse(String(value ?? ""));
  } catch {
    return null;
  }
}
