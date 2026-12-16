"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AI_PROVIDERS, AI_PROVIDER_DEFAULTS, type AiProvider } from "@/lib/ai-settings";
import {
  activateAiConnectionAction,
  createAiConnectionAction,
  removeAiConnectionAction,
  testAiConnectionByIdAction,
  type ConnectionActionState,
} from "@/server/ai-connection-actions";
import type { AiConnectionView } from "@/lib/ai-connection-view";

export function AiConnections({
  connections,
  tableReady,
  secretReady,
}: {
  connections: AiConnectionView[];
  tableReady: boolean;
  secretReady: boolean;
}) {
  const [provider, setProvider] = useState<AiProvider>("grok");
  const preset = AI_PROVIDER_DEFAULTS[provider];
  const [created, create, creating] = useActionState(createAiConnectionAction, null as ConnectionActionState);

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {connections.length === 0 ? <p className="text-sm text-muted">No connection is configured.</p> : null}
        {connections.map((connection) => (
          <div key={connection.id} className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">
                {connection.providerLabel}
                {connection.label && connection.label !== "Environment" ? ` · ${connection.label}` : ""}
              </p>
              <p className="text-sm text-muted">{connection.status}</p>
            </div>
            <p className="mt-1 text-sm text-muted">
              {connection.model} · {connection.maskedKey} · {connection.source === "environment" ? "Environment" : "Saved in the app"}
            </p>
            {connection.removable ? null : (
              <p className="mt-2 text-sm text-muted">This key is managed in Vercel or .env.local and cannot be removed here.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <TestConnection id={connection.id} />
              {connection.removable && !connection.active ? (
                <form action={activateAiConnectionAction}>
                  <input name="id" type="hidden" value={connection.id} />
                  <Button type="submit" variant="outline">Use this connection</Button>
                </form>
              ) : null}
              {connection.removable ? <RemoveConnection id={connection.id} label={connection.label || connection.providerLabel} /> : null}
            </div>
          </div>
        ))}
        {connections.some((connection) => connection.source === "saved" && connection.active) ? (
          <form action={activateAiConnectionAction}>
            <input name="id" type="hidden" value="environment" />
            <Button type="submit" variant="ghost">Use the environment key instead</Button>
          </form>
        ) : null}
      </div>
      <form action={create} className="grid gap-3 border-t border-border pt-4">
        <h3 className="font-medium">Set up a new connection</h3>
        {tableReady ? null : <p className="text-sm text-warning">Saving a connection needs a database update. The environment key still works.</p>}
        {secretReady ? null : <p className="text-sm text-warning">Set AI_KEY_ENCRYPTION_SECRET before saving a key. The value stays on the server.</p>}
        <label className="max-w-md">
          <Label>Provider</Label>
          <select
            name="provider"
            className="mt-1 h-9 w-full rounded-md border border-border bg-white px-3 text-sm"
            value={provider}
            onChange={(event) => setProvider(event.target.value as AiProvider)}
          >
            {AI_PROVIDERS.map((item) => (
              <option key={item} value={item}>{AI_PROVIDER_DEFAULTS[item].label}</option>
            ))}
          </select>
        </label>
        <label>
          <Label>Model</Label>
          <Input name="model" key={provider} defaultValue={preset.model} aria-label="Connection model" />
        </label>
        <label>
          <Label>Endpoint URL</Label>
          <Input name="endpointUrl" key={`${provider}-url`} defaultValue={preset.endpointUrl} aria-label="Connection endpoint" />
        </label>
        <label className="max-w-md">
          <Label>Label</Label>
          <Input name="label" placeholder="Optional" aria-label="Connection label" />
        </label>
        <label className="max-w-md">
          <Label>API key</Label>
          <Input name="apiKey" type="password" autoComplete="off" aria-label="API key" />
        </label>
        <div>
          <Button type="submit" disabled={creating || !tableReady || !secretReady}>{creating ? "Testing…" : "Test and save"}</Button>
        </div>
        {created ? <p className={`text-sm ${created.ok ? "text-muted" : "text-warning"}`}>{created.message}</p> : null}
      </form>
    </div>
  );
}

function TestConnection({ id }: { id: string }) {
  const [state, action, pending] = useActionState(testAiConnectionByIdAction, null as ConnectionActionState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input name="id" type="hidden" value={id} />
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Testing…" : "Test connection"}</Button>
      {state ? <span className={`text-sm ${state.ok ? "text-muted" : "text-warning"}`}>{state.message}</span> : null}
    </form>
  );
}

function RemoveConnection({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>Remove connection</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Remove {label}?</DialogTitle>
          <DialogDescription>The saved key is deleted. Scoring uses the environment key when no saved connection is active.</DialogDescription>
          <form action={removeAiConnectionAction} className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <input name="id" type="hidden" value={id} />
            <Button type="submit">Remove</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
