import Link from "next/link";
import { Suspense } from "react";

import { AiConnections } from "@/components/ai-connections";
import { AiSettingsForm } from "@/components/ai-settings-form";
import { Card } from "@/components/ui/card";
import { keyStatus } from "@/lib/ai-settings";
import { loadAiRuntime } from "@/server/ai-client";
import { listAiConnections } from "@/server/ai-connection-store";

export default function AiSettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading AI settings…</p>}>
      <AiSettingsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AiSettingsContent({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const params = await searchParams;
  const settings = await loadAiRuntime();
  const listed = await listAiConnections(settings);
  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm text-muted">
          <Link href="/settings">Settings</Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">AI</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          The AI only suggests a level with a quoted reason. A reviewer accepts or edits that suggestion. It does not change a stage, reject anyone, or send email.
        </p>
      </header>
      {params.error === "invalid" ? <p className="text-sm text-warning">Enter an http or https endpoint and a model.</p> : null}
      {params.saved === "1" ? <p className="text-sm text-muted">Saved. The API key was not stored.</p> : null}
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Connections</h2>
        <AiConnections connections={listed.connections} secretReady={listed.secretReady} tableReady={listed.tableReady} />
      </Card>
      <Card className="p-4">
        <AiSettingsForm
          provider={settings.provider}
          endpointUrl={settings.endpointUrl}
          model={settings.model}
          keys={{
            grok: keyStatus("grok", { xai: process.env.XAI_API_KEY }) === "set" ? "set" : "missing",
            custom: keyStatus("custom", { custom: process.env.AI_CUSTOM_API_KEY }) === "set" ? "set" : "missing",
          }}
        />
      </Card>
    </div>
  );
}
