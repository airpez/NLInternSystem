"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { appSettings } from "@/db/schema";
import { isHttpUrl, parseAiProvider, type AiSettings } from "@/lib/ai-settings";
import { AiRequestError, sendChatPrompt } from "@/server/ai-client";
import { requireAdmin } from "@/server/auth";

const AI_KEY = "ai";

export async function saveAiSettingsAction(formData: FormData) {
  await requireAdmin();
  const settings = settingsFromForm(formData);
  if (!settings) redirect("/settings/ai?error=invalid");
  const db = getDb();
  await db
    .insert(appSettings)
    .values({ key: AI_KEY, value: settings })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: settings, updatedAt: new Date() } });
  revalidatePath("/settings/ai");
  redirect("/settings/ai?saved=1");
}

export async function testAiConnectionAction(_previous: AiTestResult | null, formData: FormData): Promise<AiTestResult> {
  await requireAdmin();
  const settings = settingsFromForm(formData);
  if (!settings) return { ok: false, message: "Enter an http or https endpoint and a model." };
  try {
    const result = await sendChatPrompt("Reply with the word OK", settings);
    return { ok: true, text: result.text, ms: result.elapsedMs };
  } catch (error) {
    const message = error instanceof AiRequestError ? error.message : "The connection test failed.";
    return { ok: false, message };
  }
}

export type AiTestResult = { ok: true; text: string; ms: number } | { ok: false; message: string };

function settingsFromForm(formData: FormData): AiSettings | null {
  const provider = parseAiProvider(String(formData.get("provider") ?? ""));
  const endpointUrl = String(formData.get("endpointUrl") ?? "").trim();
  const model = String(formData.get("model") ?? "").trim();
  if (provider !== "custom" && (!model || !isHttpUrl(endpointUrl))) return null;
  if (provider === "custom" && endpointUrl && !isHttpUrl(endpointUrl)) return null;
  if (provider === "custom" && (!endpointUrl || !model)) return null;
  return { provider, endpointUrl, model };
}
