"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { activities, applications, positions, stages } from "@/db/schema";
import { requireAdmin } from "@/server/auth";

/** The person opened Gmail. Nothing is sent from the server. The stage moves to Communication sent. */
export async function recordInvitationAction(applicationId: string) {
  const admin = await requireAdmin();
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
  const [next] = await db.select().from(stages).where(eq(stages.key, "task_sent")).limit(1);
  if (!current || !next) return;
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
    body: `Invitation to meet opened in Gmail by ${admin.name}.`,
    metadata: { fromStage: current.key, toStage: next.key },
  });
  revalidatePath("/applicants");
  revalidatePath("/in-process");
  revalidatePath(`/positions/${current.positionSlug}`);
  revalidatePath(`/applications/${applicationId}`);
  redirect(`/applications/${applicationId}`);
}
