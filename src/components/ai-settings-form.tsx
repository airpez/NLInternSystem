"use client";

import { useActionState, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AI_PROVIDERS, AI_PROVIDER_DEFAULTS, keyStatusLabel, type AiProvider } from "@/lib/ai-settings";
import { saveAiSettingsAction, testAiConnectionAction, type AiTestResult } from "@/server/ai-actions";

export function AiSettingsForm({
  provider,
  endpointUrl,
  model,
  keys,
}: {
  provider: AiProvider;
  endpointUrl: string;
  model: string;
  keys: { grok: "set" | "missing"; custom: "set" | "missing" };
}) {
  const [currentProvider, setCurrentProvider] = useState(provider);
  const [url, setUrl] = useState(endpointUrl);
  const [currentModel, setCurrentModel] = useState(model);
  const [result, testAction, pending] = useActionState(testAiConnectionAction, null as AiTestResult | null);
  const preset = AI_PROVIDER_DEFAULTS[currentProvider];
  const keyState = currentProvider === "ollama" ? "not_required" : keys[currentProvider];

  function chooseProvider(next: AiProvider) {
    setCurrentProvider(next);
    setUrl(AI_PROVIDER_DEFAULTS[next].endpointUrl);
    setCurrentModel(AI_PROVIDER_DEFAULTS[next].model);
  }

  return (
    <form action={saveAiSettingsAction} className="space-y-4">
      <label className="block max-w-md">
        <Label>Provider</Label>
        <select
          name="provider"
          aria-label="Provider"
          className="mt-1 h-9 w-full rounded-md border border-border bg-white px-3 text-sm"
          value={currentProvider}
          onChange={(event) => chooseProvider(event.target.value as AiProvider)}
        >
          {AI_PROVIDERS.map((item) => (
            <option key={item} value={item}>
              {AI_PROVIDER_DEFAULTS[item].label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <Label>Endpoint URL</Label>
        <Input name="endpointUrl" value={url} onChange={(event) => setUrl(event.target.value)} aria-label="Endpoint URL" />
      </label>
      <label className="block max-w-md">
        <Label>Model</Label>
        <Input name="model" value={currentModel} onChange={(event) => setCurrentModel(event.target.value)} aria-label="Model" />
      </label>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={keyState === "set" ? "accent" : keyState === "missing" ? "warning" : "neutral"}>{keyStatusLabel(keyState)}</Badge>
        <p className="text-muted">
          {preset.envVar ? `Set ${preset.envVar} in the environment. The key stays out of this page and the database.` : "Ollama does not use an API key."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Save</Button>
        <Button type="submit" variant="outline" formAction={testAction} disabled={pending}>
          {pending ? "Testing…" : "Test connection"}
        </Button>
      </div>
      {result?.ok ? (
        <p className="text-sm">
          Reply in {result.ms} ms: {result.text || "(empty)"}
        </p>
      ) : null}
      {result && !result.ok ? <p className="text-sm text-warning">{result.message}</p> : null}
    </form>
  );
}
