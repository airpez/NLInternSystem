"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { activities, applications, positions, rubrics } from "@/db/schema";
import { blankRubric, parseRubricDraft } from "@/lib/rubric";
import { picksFromSnapshot, scoreRubric, tierLabel, type AiScoreSuggestion, type ScoreSnapshot } from "@/lib/rubric-score";
import { requireAdmin } from "@/server/auth";
import { scoringAiStatus, suggestWithAi } from "@/server/scoring-ai";
import { shouldKeepSystemScore } from "@/lib/system-score";
import { afterApplicationScored } from "@/server/after-score";
import { insertRubric, loadRubric, listPositionRubrics, replaceDraft, subjectsForPosition, writeScore } from "@/server/rubric-store";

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
  const useAi = formData.get("useAi") === "1";
  const status = useAi ? await scoringAiStatus() : null;
  const people = await subjectsForPosition(rubric.positionId);
  const db = getDb();
  for (const person of people) {
    const previous = person.snapshot?.rubricId === rubric.id ? person.snapshot : null;
    const suggested = useAi && status?.available ? await suggestWithAi(rubric, person.subject) : null;
    const snapshot = scoreRubric({
      rubric,
      subject: person.subject,
      picks: picksFromSnapshot(person.snapshot),
      previous: { total: person.snapshot?.total ?? null, tier: person.snapshot ? tierLabel(person.snapshot) : null },
      ...aiCarry(previous, suggested, useAi ? status?.available === true : previous?.aiAvailable === true),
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
  const previous = person.snapshot?.rubricId === active.id ? person.snapshot : null;
  const picks = picksFromSnapshot(previous);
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
    ...aiCarry(previous, null, previous?.aiAvailable === true),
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
  await applyAiScore(admin.id, applicationId, rubric, false);
  redirect(`/applications/${applicationId}`);
}

export type ScoreRowState = { applicationId: string; review: boolean; error: string | null } | null;

/** One row on a list. Each call scores only that application, so two rows can run together. */
export async function scoreRowWithAiAction(_previous: ScoreRowState, formData: FormData): Promise<ScoreRowState> {
  const admin = await requireAdmin();
  const applicationId = String(formData.get("applicationId") ?? "");
  const rubricId = String(formData.get("rubricId") ?? "");
  const rubric = await loadRubric(rubricId);
  if (!rubric || rubric.status === "archived") {
    return { applicationId, review: false, error: "This position has no scoring rubric." };
  }
  const result = await applyAiScore(admin.id, applicationId, rubric, true);
  return { applicationId, review: result.review, error: result.error };
}

/** Intake scoring. No admin session. A failure leaves the row unscored. */
export async function scoreSubmittedApplication(applicationId: string) {
  try {
    const wrote = await scoreApplicationAsSystem(applicationId);
    if (wrote) await afterApplicationScored(applicationId);
  } catch (error) {
    console.error(
      `Automatic scoring failed for ${applicationId}: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }
}

async function scoreApplicationAsSystem(applicationId: string) {
  const [app] = await getDb()
    .select({ positionId: applications.positionId })
    .from(applications)
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!app) return false;
  const choices = await listPositionRubrics(app.positionId);
  const picked = choices.find((rubric) => rubric.status === "draft") ?? choices.find((rubric) => rubric.status === "approved");
  if (!picked) {
    console.error(`Automatic scoring skipped for ${applicationId}: this position has no rubric.`);
    return false;
  }
  const rubric = await loadRubric(picked.id);
  if (!rubric || rubric.status === "archived") return false;
  const result = await applyAiScore(null, applicationId, rubric, true, "system");
  return result.wrote;
}

async function applyAiScore(
  adminId: string | null,
  applicationId: string,
  rubric: NonNullable<Awaited<ReturnType<typeof loadRubric>>>,
  requireAi: boolean,
  actor: "admin" | "system" = "admin",
) {
  const people = await subjectsForPosition(rubric.positionId);
  const person = people.find((item) => item.applicationId === applicationId);
  if (!person) return { review: false, error: "That applicant is not on this position.", wrote: false };
  const status = await scoringAiStatus();
  if (requireAi && !status.available) {
    if (actor === "system") console.error(`Automatic scoring skipped for ${applicationId}: ${status.reason}`);
    return { review: false, error: status.reason, wrote: false };
  }
  const previous = person.snapshot?.rubricId === rubric.id ? person.snapshot : null;
  let suggested: { suggestion: AiScoreSuggestion; error: string | null; elapsedMs: number } | null = null;
  if (status.available) {
    try {
      suggested = await suggestWithAi(rubric, person.subject);
    } catch (error) {
      if (actor !== "system") throw error;
      console.error(
        `Automatic scoring failed for ${applicationId}: ${error instanceof Error ? error.message : "unknown error"}`,
      );
      return { review: false, error: "The AI suggestion failed.", wrote: false };
    }
  }
  const suggestedFactors = suggested?.suggestion.factors.length ?? 0;
  if (actor === "system" && !shouldKeepSystemScore({ aiAvailable: status.available, suggestedFactors })) {
    console.error(`Automatic scoring skipped for ${applicationId}: ${suggested?.error ?? "The AI suggestion failed."}`);
    return { review: false, error: suggested?.error ?? "The AI suggestion failed.", wrote: false };
  }
  const snapshot = scoreRubric({
    rubric,
    subject: person.subject,
    picks: picksFromSnapshot(previous),
    previous: person.snapshot ? { total: person.snapshot.total, tier: tierLabel(person.snapshot) } : null,
    ...aiCarry(previous, suggested, status.available),
  });
  await writeScore(applicationId, rubric, snapshot);
  await getDb().insert(activities).values({
    applicationId,
    adminId,
    actor,
    type: "score",
    body: scoreActivity(rubric.title, rubric.version, snapshot),
    metadata: { rubricId: rubric.id, total: snapshot.total, tier: snapshot.tier, ai: true, aiFailed: Boolean(snapshot.aiError) },
  });
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/applicants");
  revalidatePath("/in-process");
  const [place] = await getDb()
    .select({ slug: positions.slug })
    .from(applications)
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (place) revalidatePath(`/positions/${place.slug}`);
  const suggestedCount = snapshot.aiInput?.factors.length ?? 0;
  return {
    review: suggestedCount > 0,
    error: suggestedCount > 0 ? null : snapshot.aiError ?? "The AI suggestion failed.",
    wrote: true,
  };
}

export async function acceptAiAction(formData: FormData) {
  const admin = await requireAdmin();
  const applicationId = String(formData.get("applicationId") ?? "");
  const rubricId = String(formData.get("rubricId") ?? "");
  const rubric = await loadRubric(rubricId);
  if (!rubric) redirect(`/applications/${applicationId}?error=rubric`);
  const people = await subjectsForPosition(rubric.positionId);
  const person = people.find((item) => item.applicationId === applicationId);
  const previous = person?.snapshot?.rubricId === rubric.id ? person.snapshot : null;
  if (!person || !previous?.aiInput) redirect(`/applications/${applicationId}`);
  const picks = { ...picksFromSnapshot(previous), ...picksFromSuggestion(previous.aiInput) };
  const snapshot = scoreRubric({
    rubric,
    subject: person.subject,
    picks,
    previous: { total: previous.total, tier: tierLabel(previous) },
    ...aiCarry(previous, null, previous.aiAvailable),
  });
  await writeScore(applicationId, rubric, snapshot);
  await getDb().insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "score",
    body: `Accepted the AI suggestions on ${rubric.title} v${rubric.version}. Stage was not changed.`,
    metadata: { rubricId: rubric.id, total: snapshot.total, tier: snapshot.tier },
  });
  revalidatePath(`/applications/${applicationId}`);
  revalidatePath("/applicants");
  redirect(`/applications/${applicationId}`);
}

function aiCarry(
  previous: ScoreSnapshot | null,
  suggested: { suggestion: AiScoreSuggestion; error: string | null; elapsedMs: number } | null,
  aiAvailable: boolean,
) {
  if (suggested) {
    const hasWork = suggested.suggestion.factors.length > 0 || (suggested.suggestion.errors?.length ?? 0) > 0;
    return {
      ai: hasWork ? suggested.suggestion : previous?.aiInput ?? null,
      aiAvailable,
      aiError: suggested.suggestion.factors.length ? null : suggested.error,
      aiElapsedMs: suggested.elapsedMs,
    };
  }
  return {
    ai: previous?.aiInput ?? null,
    aiAvailable,
    aiError: previous?.aiError ?? null,
    aiElapsedMs: previous?.aiElapsedMs ?? null,
  };
}

function picksFromSuggestion(suggestion: AiScoreSuggestion) {
  const picks: ReturnType<typeof picksFromSnapshot> = {};
  for (const factor of suggestion.factors) {
    picks[factor.key] = { levelId: factor.levelId, count: factor.count, parts: factor.parts };
  }
  return picks;
}

function scoreActivity(title: string, version: number, snapshot: ScoreSnapshot) {
  const suggested = snapshot.aiInput?.factors.length ?? 0;
  const failed = snapshot.aiInput?.errors?.length ?? 0;
  if (suggested && failed) {
    return `Scored with ${title} v${version}. The AI suggested ${suggested} factors. ${failed} failed. Stage was not changed.`;
  }
  if (snapshot.aiError) {
    return `Scored with ${title} v${version}. The AI suggestion failed: ${snapshot.aiError} Stage was not changed.`;
  }
  if (snapshot.aiInput) {
    return `Scored with ${title} v${version}. The AI suggested ${suggested} factors. Stage was not changed.`;
  }
  return `Scored with ${title} v${version}. Stage was not changed.`;
}

function safeJson(value: FormDataEntryValue | null) {
  try {
    return JSON.parse(String(value ?? ""));
  } catch {
    return null;
  }
}
