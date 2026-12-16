"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { parseNotifyThreshold } from "@/lib/position-owner";
import { requireAdmin } from "@/server/auth";
import { writePositionAlert } from "@/server/position-alert";

export async function savePositionAlertAction(positionId: string, formData: FormData) {
  await requireAdmin();
  const slug = String(formData.get("slug") ?? "");
  const parsed = parseNotifyThreshold(String(formData.get("notifyThreshold") ?? ""));
  if (!parsed.ok) redirect(`/positions/${slug}?error=threshold`);
  const owner = String(formData.get("ownerId") ?? "").trim();
  const saved = await writePositionAlert(positionId, {
    ownerAdminId: owner || null,
    notifyThreshold: parsed.value,
  });
  if (!saved.ready) redirect(`/positions/${slug}?error=alert-columns`);
  revalidatePath(`/positions/${slug}`);
  revalidatePath("/dashboard");
  redirect(`/positions/${slug}?saved=alert`);
}
