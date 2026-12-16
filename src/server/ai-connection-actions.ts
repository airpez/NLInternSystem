"use server";

import { revalidatePath } from "next/cache";

import { AI_PROVIDER_DEFAULTS, isHttpUrl, parseAiProvider, scrubSecret } from "@/lib/ai-settings";
import { AiRequestError, sendChatPrompt } from "@/server/ai-client";
import {
  activateAiConnection,
  clearActiveAiConnection,
  encryptionSecret,
  insertAiConnection,
  removeAiConnection,
  savedKeyFor,
} from "@/server/ai-connection-store";
import { requireAdmin } from "@/server/auth";

export type ConnectionActionState = { ok: boolean; message: string } | null;

export async function createAiConnectionAction(_previous: ConnectionActionState, formData: FormData): Promise<ConnectionActionState> {
  const admin = await requireAdmin();
  const provider = parseAiProvider(String(formData.get("provider") ?? "grok"));
  const model = String(formData.get("model") ?? "").trim() || AI_PROVIDER_DEFAULTS[provider].model;
  const endpointUrl = String(formData.get("endpointUrl") ?? "").trim() || AI_PROVIDER_DEFAULTS[provider].endpointUrl;
  const label = String(formData.get("label") ?? "").trim();
  const apiKey = String(formData.get("apiKey") ?? "");
  if (!model || !isHttpUrl(endpointUrl)) return { ok: false, message: "Enter an http or https endpoint and a model." };
  if (provider !== "ollama" && !apiKey.trim()) return { ok: false, message: "Enter an API key." };
  if (!encryptionSecret()) return { ok: false, message: "Set AI_KEY_ENCRYPTION_SECRET before saving a key." };
  try {
    await sendChatPrompt("Reply with the word OK", { provider, model, endpointUrl }, { apiKey, maxChars: 80 });
  } catch (error) {
    const message = error instanceof AiRequestError ? error.message : "The connection test failed.";
    return { ok: false, message: scrubSecret(message, [apiKey]) };
  }
  const saved = await insertAiConnection({ adminId: admin.id, provider, model, endpointUrl, label, apiKey });
  if (!saved.ok) return saved;
  revalidatePath("/settings/ai");
  return { ok: true, message: "Connection saved and set as the one in use." };
}

export async function testAiConnectionByIdAction(_previous: ConnectionActionState, formData: FormData): Promise<ConnectionActionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  try {
    if (id.startsWith("env:")) {
      const provider = parseAiProvider(id.slice(4));
      const preset = AI_PROVIDER_DEFAULTS[provider];
      await sendChatPrompt("Reply with the word OK", { provider, model: preset.model, endpointUrl: preset.endpointUrl }, { maxChars: 80 });
    } else {
      const saved = await savedKeyFor(id);
      if (!saved) return { ok: false, message: "That saved connection could not be read." };
      await sendChatPrompt("Reply with the word OK", saved, { apiKey: saved.apiKey, maxChars: 80 });
    }
    return { ok: true, message: "Connection works." };
  } catch (error) {
    const message = error instanceof AiRequestError ? error.message : "The connection test failed.";
    return { ok: false, message: scrubSecret(message) };
  }
}

export async function removeAiConnectionAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id.startsWith("env:")) await removeAiConnection(admin.id, id);
  revalidatePath("/settings/ai");
}

export async function activateAiConnectionAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id === "environment") await clearActiveAiConnection(admin.id);
  else if (!id.startsWith("env:")) await activateAiConnection(admin.id, id);
  revalidatePath("/settings/ai");
}
