import { Suspense } from "react";

import { EmailRuleForm } from "@/components/email-rule-form";
import { EmailTemplateForm } from "@/components/email-template-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toggleRuleAction, toggleTemplateAction } from "@/server/email-actions";
import { listEmailSettings, listStages, listTracks } from "@/server/queries";

export default function EmailsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading emails…</p>}>
      <EmailsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function EmailsContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const [templates, stageList, trackList] = await Promise.all([
    listEmailSettings(),
    listStages(),
    listTracks(),
  ]);
  const stages = stageList.map((stage) => ({ id: stage.id, label: stage.label }));
  const tracks = trackList.map((track) => ({ slug: track.slug, name: track.name }));
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Emails</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Templates and the rules that fire them. Everything stays off until you turn a template and its rule on. Nothing is sent until an email provider is configured. A decline template is never sent on its own.
        </p>
      </header>
      {params.error === "invalid" ? <p className="text-sm text-warning">Use a key, a subject, and a body.</p> : null}
      {params.error === "exists" ? <p className="text-sm text-warning">That template key is already in use.</p> : null}
      {params.error === "stage" ? <p className="text-sm text-warning">A stage-entered rule needs a stage.</p> : null}
      {params.error === "rule" ? <p className="text-sm text-warning">Choose a template and an event.</p> : null}
      {templates.map((template) => (
        <Card key={template.id} className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{template.key}</h2>
              <p className="text-sm text-muted">{template.subject}</p>
            </div>
            <form action={toggleTemplateAction} className="flex items-center gap-2">
              <input name="id" type="hidden" value={template.id} />
              <Badge variant={template.active ? "accent" : "neutral"}>{template.active ? "On" : "Off"}</Badge>
              <Button type="submit" variant="outline">
                {template.active ? "Turn off" : "Turn on"}
              </Button>
            </form>
          </div>
          <EmailTemplateForm template={template} />
          <div>
            <h3 className="text-sm font-medium">Rules</h3>
            <ul className="mt-2 space-y-3">
              {template.rules.map((rule) => (
                <li key={rule.id} className="rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm">
                      {rule.event.replaceAll("_", " ")}
                      {rule.stageLabel ? ` · ${rule.stageLabel}` : ""}
                      {rule.trackSlug ? ` · ${rule.trackSlug}` : ""}
                    </p>
                    <form action={toggleRuleAction} className="flex items-center gap-2">
                      <input name="id" type="hidden" value={rule.id} />
                      <Badge variant={rule.active ? "accent" : "neutral"}>{rule.active ? "On" : "Off"}</Badge>
                      <Button type="submit" variant="ghost">
                        {rule.active ? "Deactivate" : "Activate"}
                      </Button>
                    </form>
                  </div>
                  <EmailRuleForm
                    rule={rule}
                    stages={stages}
                    templateId={template.id}
                    tracks={tracks}
                  />
                </li>
              ))}
            </ul>
            <EmailRuleForm stages={stages} templateId={template.id} tracks={tracks} />
          </div>
        </Card>
      ))}
      <Card className="p-4">
        <h2 className="font-semibold">New template</h2>
        <div className="mt-3">
          <EmailTemplateForm />
        </div>
      </Card>
    </div>
  );
}
