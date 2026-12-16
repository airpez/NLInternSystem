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
import { readActiveConnection } from "@/server/ai-connection-store";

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
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  reasoningEffort?: "low";
  apiKey?: string;
};

/** Send one chat prompt using the saved endpoint and the env key. The key stays in the request header. */
export async function sendChatPrompt(prompt: string, override?: Partial<AiSettings>, options?: ChatPromptOptions) {
  const active = options?.apiKey ? null : await readActiveConnection();
  const saved = await loadAiRuntime();
  const settings = parseAiSettings(
    active
      ? { provider: active.provider, endpointUrl: active.endpointUrl, model: active.model, ...override }
      : { ...saved, ...override },
  );
  const key = options?.apiKey || active?.apiKey || aiKeyFromEnv(settings.provider);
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
  const sampling = chatSampling(settings.provider, options);
  const body =
    settings.provider === "ollama"
      ? { model: settings.model, messages, stream: false, ...(jsonMode ? { format: "json" } : {}), ...sampling }
      : { model: settings.model, messages, ...(jsonMode ? { response_format: { type: "json_object" } } : {}), ...sampling };
  const timeoutMs = options?.timeoutMs ?? TIMEOUT_MS;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = options?.signal ? AbortSignal.any([timeoutSignal, options.signal]) : timeoutSignal;
  const started = Date.now();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (options?.signal?.aborted) throw new AiRequestError("Stopped after 75s.");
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

function chatSampling(provider: AiProvider, options?: ChatPromptOptions) {
  if (options?.temperature == null && options?.maxTokens == null && !options?.reasoningEffort) return {};
  if (provider === "ollama") {
    return {
      options: {
        ...(options.temperature == null ? {} : { temperature: options.temperature }),
        ...(options.maxTokens == null ? {} : { num_predict: options.maxTokens }),
      },
    };
  }
  return {
    ...(options?.temperature == null ? {} : { temperature: options.temperature }),
    ...(options?.maxTokens == null
      ? {}
      : provider === "grok"
        ? { max_completion_tokens: options.maxTokens }
        : { max_tokens: options.maxTokens }),
    ...(options?.reasoningEffort ? { reasoning_effort: options.reasoningEffort } : {}),
  };
}

export class AiRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiRequestError";
  }
}
