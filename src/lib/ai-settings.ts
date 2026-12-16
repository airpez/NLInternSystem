export const AI_PROVIDERS = ["grok", "ollama", "custom"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export type AiSettings = {
  provider: AiProvider;
  endpointUrl: string;
  model: string;
};

export const AI_PROVIDER_DEFAULTS: Record<AiProvider, { label: string; endpointUrl: string; model: string; envVar: string | null }> = {
  grok: {
    label: "Grok (xAI)",
    endpointUrl: "https://api.x.ai/v1",
    model: "grok-4.7",
    envVar: "XAI_API_KEY",
  },
  ollama: {
    label: "Ollama (local)",
    endpointUrl: "http://localhost:11434",
    model: "llama3.1:8b",
    envVar: null,
  },
  custom: {
    label: "Custom (OpenAI-compatible)",
    endpointUrl: "",
    model: "",
    envVar: "AI_CUSTOM_API_KEY",
  },
};

export function parseAiProvider(value: string | null | undefined): AiProvider {
  if (value === "ollama" || value === "custom" || value === "grok") return value;
  return "grok";
}

export function parseAiSettings(value: unknown): AiSettings {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const provider = parseAiProvider(typeof record.provider === "string" ? record.provider : null);
  const endpointUrl = typeof record.endpointUrl === "string" ? record.endpointUrl.trim() : AI_PROVIDER_DEFAULTS[provider].endpointUrl;
  const model = typeof record.model === "string" ? record.model.trim() : AI_PROVIDER_DEFAULTS[provider].model;
  return { provider, endpointUrl, model };
}

export function keyStatus(provider: AiProvider, env: { xai?: string | null; custom?: string | null }): "set" | "missing" | "not_required" {
  if (provider === "ollama") return "not_required";
  const raw = provider === "grok" ? env.xai : env.custom;
  return raw && raw.trim() ? "set" : "missing";
}

export function keyStatusLabel(status: "set" | "missing" | "not_required") {
  if (status === "set") return "Key set";
  if (status === "missing") return "Missing";
  return "Not required";
}

export function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** grok-4.7, 4.6, 4.5, 4.3, and 4.20 document reasoning_effort "low". Other models are left unset so a request does not 400. */
export function grokReasoningEffort(provider: AiProvider, model: string): "low" | undefined {
  if (provider !== "grok") return undefined;
  if (/^grok-4\.(3|5|6|7|20)(\b|-)/.test(model.trim())) return "low";
  return undefined;
}

export function chatRequestUrl(provider: AiProvider, endpointUrl: string) {
  const base = endpointUrl.replace(/\/$/, "");
  if (provider === "ollama") {
    return base.endsWith("/api/chat") ? base : `${base}/api/chat`;
  }
  return base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
}

export function scrubSecret(text: string, secrets: string[] = []) {
  let out = text;
  for (const secret of secrets) {
    const trimmed = secret.trim();
    if (trimmed.length >= 6) out = out.split(trimmed).join("[redacted]");
  }
  out = out.replace(/sk-[A-Za-z0-9_\-]{8,}/g, "[redacted]");
  out = out.replace(/Bearer\s+\S+/gi, "Bearer [redacted]");
  return out.slice(0, 200);
}

export function readChatText(provider: AiProvider, body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const record = body as Record<string, unknown>;
  if (provider === "ollama") {
    const message = record.message;
    if (message && typeof message === "object" && typeof (message as { content?: unknown }).content === "string") {
      return (message as { content: string }).content;
    }
    return "";
  }
  const choices = record.choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") return "";
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  return typeof message?.content === "string" ? message.content : "";
}
