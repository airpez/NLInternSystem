import "server-only";

import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { appSettings } from "@/db/schema";
import {
  chatRequestUrl,
  keyStatus,
  parseAiSettings,
  scrubSecret,
  readChatText,
  type AiProvider,
  type AiSettings,
} from "@/lib/ai-settings";

const AI_KEY = "ai";
const TIMEOUT_MS = 20_000;

export type AiRuntime = AiSettings & {
  keyStatus: ReturnType<typeof keyStatus>;
};

export function aiKeyFromEnv(provider: AiProvider) {
  if (provider === "grok") return process.env.XAI_API_KEY ?? "";
  if (provider === "custom") return process.env.AI_CUSTOM_API_KEY ?? "";
  return "";
}

export async function loadAiRuntime(): Promise<AiRuntime> {
  const db = getDb();
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, AI_KEY)).limit(1);
  const settings = parseAiSettings(row?.value);
  return { ...settings, keyStatus: keyStatus(settings.provider, { xai: process.env.XAI_API_KEY, custom: process.env.AI_CUSTOM_API_KEY }) };
}

export type ChatPromptOptions = {
  maxChars?: number;
  json?: boolean;
  timeoutMs?: number;
};

/** Send one chat prompt using the saved endpoint and the env key. The key stays in the request header. */
export async function sendChatPrompt(prompt: string, override?: Partial<AiSettings>, options?: ChatPromptOptions) {
  const saved = await loadAiRuntime();
  const settings = parseAiSettings({ ...saved, ...override });
  const key = aiKeyFromEnv(settings.provider);
  const status = keyStatus(settings.provider, { xai: settings.provider === "grok" ? key : "", custom: settings.provider === "custom" ? key : "" });
  if (status === "missing") {
    throw new AiRequestError("The API key is missing.");
  }
  if (!settings.endpointUrl || !settings.model) {
    throw new AiRequestError("Choose an endpoint URL and a model.");
  }
  const url = chatRequestUrl(settings.provider, settings.endpointUrl);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (key) headers.authorization = `Bearer ${key}`;
  const messages = [{ role: "user", content: prompt }];
  const jsonMode = options?.json === true;
  const body =
    settings.provider === "ollama"
      ? { model: settings.model, messages, stream: false, ...(jsonMode ? { format: "json" } : {}) }
      : { model: settings.model, messages, ...(jsonMode ? { response_format: { type: "json_object" } } : {}) };
  const timeoutMs = options?.timeoutMs ?? TIMEOUT_MS;
  const started = Date.now();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new AiRequestError(timedOut ? `Timed out after ${Math.round(timeoutMs / 1000)}s.` : "Could not reach the endpoint.");
  }
  const elapsedMs = Date.now() - started;
  const raw = await response.text();
  if (!response.ok) {
    throw new AiRequestError(`HTTP ${response.status}. ${scrubSecret(raw, [key]) || response.statusText}`);
  }
  let parsed: unknown = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }
  const text = scrubSecret(readChatText(settings.provider, parsed) || raw, [key]).slice(0, options?.maxChars ?? 200);
  return { text, elapsedMs };
}

export class AiRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiRequestError";
  }
}
