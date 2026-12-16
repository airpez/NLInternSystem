import { getSql } from "@/db";
import { AI_PROVIDER_DEFAULTS, parseAiProvider, type AiProvider } from "@/lib/ai-settings";
import type { AiConnectionView } from "@/lib/ai-connection-view";
import { apiKeyLast4, decryptApiKey, encryptApiKey, maskApiKey } from "@/lib/ai-key-crypto";

export type { AiConnectionView };

type SavedRow = {
  id: string;
  provider: string;
  model: string;
  endpoint_url: string;
  label: string;
  key_ciphertext: string;
  key_last4: string;
  active: boolean;
};

export async function aiConnectionTablesReady() {
  try {
    const rows = await getSql()<{ table_name: string }[]>`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_name in ('ai_connections', 'ai_connection_events')
    `;
    const names = new Set(rows.map((row) => row.table_name));
    return { connections: names.has("ai_connections"), events: names.has("ai_connection_events") };
  } catch {
    return { connections: false, events: false };
  }
}

export function encryptionSecret() {
  return process.env.AI_KEY_ENCRYPTION_SECRET?.trim() ?? "";
}

export async function readActiveConnection(): Promise<{
  provider: AiProvider;
  model: string;
  endpointUrl: string;
  apiKey: string;
} | null> {
  try {
    const ready = await aiConnectionTablesReady();
    if (!ready.connections) return null;
    const secret = encryptionSecret();
    if (!secret) return null;
    const rows = await getSql()<SavedRow[]>`
      select id, provider, model, endpoint_url, label, key_ciphertext, key_last4, active
      from public.ai_connections
      where active = true
      order by updated_at desc
      limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      provider: parseAiProvider(row.provider),
      model: row.model,
      endpointUrl: row.endpoint_url,
      apiKey: decryptApiKey(row.key_ciphertext, secret),
    };
  } catch {
    return null;
  }
}

export async function listAiConnections(current: { provider: AiProvider; model: string }): Promise<{
  tableReady: boolean;
  secretReady: boolean;
  connections: AiConnectionView[];
}> {
  const ready = await aiConnectionTablesReady();
  const secret = encryptionSecret();
  const saved = ready.connections ? await savedRows() : [];
  const savedActive = saved.some((row) => row.active);
  const env = envConnections(current, savedActive);
  const savedViews = saved.map((row) => ({
    id: row.id,
    provider: row.provider,
    providerLabel: AI_PROVIDER_DEFAULTS[parseAiProvider(row.provider)].label,
    model: row.model,
    label: row.label,
    maskedKey: row.key_last4 ? `••••${row.key_last4}` : "Not required",
    source: "saved" as const,
    status: secret ? (row.active ? "In use" : "Saved") : "Can't read this key until AI_KEY_ENCRYPTION_SECRET is set",
    active: Boolean(secret) && row.active,
    removable: true,
  }));
  return { tableReady: ready.connections, secretReady: Boolean(secret), connections: [...savedViews, ...env] };
}

export async function insertAiConnection(input: {
  adminId: string;
  provider: AiProvider;
  model: string;
  endpointUrl: string;
  label: string;
  apiKey: string;
}) {
  const ready = await aiConnectionTablesReady();
  if (!ready.connections) return { ok: false as const, message: "AI connections need a database update. Nothing was saved." };
  const secret = encryptionSecret();
  if (!secret) return { ok: false as const, message: "Set AI_KEY_ENCRYPTION_SECRET before saving a key." };
  const sql = getSql();
  await sql`update public.ai_connections set active = false, updated_at = now() where active = true`;
  const rows = await sql<{ id: string }[]>`
    insert into public.ai_connections (provider, model, endpoint_url, label, key_ciphertext, key_last4, active, created_by)
    values (
      ${input.provider},
      ${input.model},
      ${input.endpointUrl},
      ${input.label},
      ${encryptApiKey(input.apiKey, secret)},
      ${apiKeyLast4(input.apiKey)},
      true,
      ${input.adminId}
    )
    returning id
  `;
  await audit(ready.events, {
    adminId: input.adminId,
    action: "add",
    connectionId: rows[0]?.id ?? null,
    provider: input.provider,
    model: input.model,
    label: input.label,
  });
  return { ok: true as const };
}

export async function removeAiConnection(adminId: string, id: string) {
  const ready = await aiConnectionTablesReady();
  if (!ready.connections) return;
  const rows = await getSql()<SavedRow[]>`
    delete from public.ai_connections where id = ${id}
    returning id, provider, model, endpoint_url, label, key_ciphertext, key_last4, active
  `;
  const row = rows[0];
  if (!row) return;
  await audit(ready.events, {
    adminId,
    action: "remove",
    connectionId: row.id,
    provider: row.provider,
    model: row.model,
    label: row.label,
  });
}

export async function activateAiConnection(adminId: string, id: string) {
  const ready = await aiConnectionTablesReady();
  if (!ready.connections) return;
  const sql = getSql();
  await sql`update public.ai_connections set active = false, updated_at = now()`;
  const rows = await sql<{ provider: string; model: string; label: string }[]>`
    update public.ai_connections set active = true, updated_at = now() where id = ${id}
    returning provider, model, label
  `;
  const row = rows[0];
  if (!row) return;
  await audit(ready.events, {
    adminId,
    action: "switch",
    connectionId: id,
    provider: row.provider,
    model: row.model,
    label: row.label,
  });
}

export async function clearActiveAiConnection(adminId: string) {
  const ready = await aiConnectionTablesReady();
  if (!ready.connections) return;
  await getSql()`update public.ai_connections set active = false, updated_at = now() where active = true`;
  await audit(ready.events, {
    adminId,
    action: "switch",
    connectionId: null,
    provider: "environment",
    model: "",
    label: "Environment key",
  });
}

export async function savedKeyFor(id: string) {
  const ready = await aiConnectionTablesReady();
  const secret = encryptionSecret();
  if (!ready.connections || !secret) return null;
  const rows = await getSql()<SavedRow[]>`
    select id, provider, model, endpoint_url, label, key_ciphertext, key_last4, active
    from public.ai_connections where id = ${id} limit 1
  `;
  const row = rows[0];
  if (!row) return null;
  try {
    return {
      provider: parseAiProvider(row.provider),
      model: row.model,
      endpointUrl: row.endpoint_url,
      apiKey: decryptApiKey(row.key_ciphertext, secret),
    };
  } catch {
    return null;
  }
}

async function savedRows() {
  try {
    return await getSql()<SavedRow[]>`
      select id, provider, model, endpoint_url, label, key_ciphertext, key_last4, active
      from public.ai_connections
      order by created_at desc
    `;
  } catch {
    return [];
  }
}

function envConnections(current: { provider: AiProvider; model: string }, savedActive: boolean): AiConnectionView[] {
  const rows: AiConnectionView[] = [];
  const xai = process.env.XAI_API_KEY?.trim() ?? "";
  const custom = process.env.AI_CUSTOM_API_KEY?.trim() ?? "";
  if (xai) {
    rows.push(envRow("grok", current.provider === "grok" ? current.model : AI_PROVIDER_DEFAULTS.grok.model, maskApiKey(xai), !savedActive && current.provider === "grok"));
  }
  if (custom) {
    rows.push(envRow("custom", current.provider === "custom" ? current.model : AI_PROVIDER_DEFAULTS.custom.model, maskApiKey(custom), !savedActive && current.provider === "custom"));
  }
  if (!xai && current.provider === "ollama") {
    rows.push(envRow("ollama", current.model || AI_PROVIDER_DEFAULTS.ollama.model, "Not required", !savedActive));
  }
  return rows;
}

function envRow(provider: AiProvider, model: string, maskedKey: string, active: boolean): AiConnectionView {
  return {
    id: `env:${provider}`,
    provider,
    providerLabel: AI_PROVIDER_DEFAULTS[provider].label,
    model,
    label: "Environment",
    maskedKey,
    source: "environment",
    status: active ? "In use" : "Environment fallback",
    active,
    removable: false,
  };
}

async function audit(
  eventsReady: boolean,
  input: { adminId: string; action: string; connectionId: string | null; provider: string; model: string; label: string },
) {
  if (!eventsReady) return;
  await getSql()`
    insert into public.ai_connection_events (admin_id, action, connection_id, provider, model, label)
    values (${input.adminId}, ${input.action}, ${input.connectionId}, ${input.provider}, ${input.model}, ${input.label})
  `;
}
