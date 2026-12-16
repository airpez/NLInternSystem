"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { activities, applications, positions, stages } from "@/db/schema";
import { decisionButton, decisionLog } from "@/lib/what-to-do";
import { requireAdmin } from "@/server/auth";

/** A person confirmed a stage move from the What to do now card. Nothing is emailed by the server. */
export async function applyDecisionAction(applicationId: string, formData: FormData) {
  const admin = await requireAdmin();
  const decisionId = String(formData.get("decision") ?? "");
  const db = getDb();
  const [current] = await db
    .select({
      stageId: applications.stageId,
      key: stages.key,
      positionSlug: positions.slug,
    })
    .from(applications)
    .innerJoin(stages, eq(applications.stageId, stages.id))
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  const button = current ? decisionButton(current.key, decisionId) : null;
  if (!current || !button || button.kind !== "move" || !button.toStageKey) {
    redirect(`/applications/${applicationId}`);
  }
  const [next] = await db.select().from(stages).where(eq(stages.key, button.toStageKey)).limit(1);
  if (!next) redirect(`/applications/${applicationId}`);
  const emailed = button.offerDeclineEmail === true && formData.get("emailed") === "1";
  if (current.stageId !== next.id) {
    await db
      .update(applications)
      .set({ stageId: next.id, stageEnteredAt: new Date(), lastActivityAt: new Date() })
      .where(eq(applications.id, applicationId));
  } else {
    await db.update(applications).set({ lastActivityAt: new Date() }).where(eq(applications.id, applicationId));
  }
  await db.insert(activities).values({
    applicationId,
    adminId: admin.id,
    actor: "admin",
    type: "stage_change",
    body: decisionLog(decisionId, admin.name, emailed),
    metadata: { fromStage: current.key, toStage: next.key },
  });
  revalidatePath("/applicants");
  revalidatePath("/in-process");
  revalidatePath(`/positions/${current.positionSlug}`);
  revalidatePath(`/applications/${applicationId}`);
  redirect(`/applications/${applicationId}`);
}
