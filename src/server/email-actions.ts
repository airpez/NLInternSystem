"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { emailRules, emailTemplates } from "@/db/schema";
import { parseEmailAudience, type EmailEvent } from "@/lib/email";
import { requireAdmin } from "@/server/auth";

const EVENTS = new Set<EmailEvent>(["form_submitted", "stage_entered", "manual"]);

function refresh() {
  revalidatePath("/settings/emails");
}

export async function toggleTemplateAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [template] = await db.select().from(emailTemplates).where(eq(emailTemplates.id, id)).limit(1);
  if (!template) redirect("/settings/emails");
  await db.update(emailTemplates).set({ active: !template.active }).where(eq(emailTemplates.id, id));
  refresh();
  redirect("/settings/emails");
}

export async function saveTemplateAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const key = String(formData.get("key") ?? "").trim().toLowerCase();
  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n");
  const audience = parseEmailAudience(String(formData.get("audience") ?? ""));
  if (!/^[a-z0-9_]+$/.test(key) || !subject || !body.trim()) {
    redirect("/settings/emails?error=invalid");
  }
  const db = getDb();
  if (id) {
    const [other] = await db.select({ id: emailTemplates.id }).from(emailTemplates).where(eq(emailTemplates.key, key)).limit(1);
    if (other && other.id !== id) redirect("/settings/emails?error=exists");
    await db.update(emailTemplates).set({ key, subject, body, audience }).where(eq(emailTemplates.id, id));
  } else {
    const [other] = await db.select({ id: emailTemplates.id }).from(emailTemplates).where(eq(emailTemplates.key, key)).limit(1);
    if (other) redirect("/settings/emails?error=exists");
    await db.insert(emailTemplates).values({ key, subject, body, audience, active: false });
  }
  refresh();
  redirect("/settings/emails");
}

export async function saveRuleAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const templateId = String(formData.get("templateId") ?? "");
  const event = String(formData.get("event") ?? "") as EmailEvent;
  const stageId = String(formData.get("stageId") ?? "");
  const trackSlug = String(formData.get("trackSlug") ?? "").trim();
  if (!templateId || !EVENTS.has(event)) redirect("/settings/emails?error=rule");
  if (event === "stage_entered" && !stageId) redirect("/settings/emails?error=stage");
  const db = getDb();
  const values = {
    templateId,
    event,
    stageId: event === "stage_entered" ? stageId : null,
    trackSlug: trackSlug || null,
  };
  if (id) {
    await db.update(emailRules).set(values).where(eq(emailRules.id, id));
  } else {
    await db.insert(emailRules).values({ ...values, active: false });
  }
  refresh();
  redirect("/settings/emails");
}

export async function toggleRuleAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [rule] = await db.select().from(emailRules).where(eq(emailRules.id, id)).limit(1);
  if (!rule) redirect("/settings/emails");
  await db.update(emailRules).set({ active: !rule.active }).where(eq(emailRules.id, id));
  refresh();
  redirect("/settings/emails");
}
