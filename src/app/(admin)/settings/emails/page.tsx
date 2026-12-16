import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { EmailRuleForm } from "@/components/email-rule-form";
import { EmailTemplateForm } from "@/components/email-template-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { audienceLabel } from "@/lib/email";
import { toggleRuleAction, toggleTemplateAction } from "@/server/email-actions";
import { listEmailSettings, listStages, listTracks } from "@/server/queries";

export default function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; template?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading emails…</p>}>
      <EmailsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function EmailsContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; template?: string }>;
}) {
  const params = await searchParams;
  const [templates, stageList, trackList] = await Promise.all([
    listEmailSettings(),
    listStages(),
    listTracks(),
  ]);
  if (!params.template) {
    const next = new URLSearchParams();
    next.set("template", templates[0]?.key ?? "new");
    if (params.error) next.set("error", params.error);
    redirect(`/settings/emails?${next.toString()}`);
  }

  const creating = params.template === "new";
  const selected = creating ? null : (templates.find((template) => template.key === params.template) ?? null);
  const stages = stageList.map((stage) => ({ id: stage.id, label: stage.label }));
  const tracks = trackList.map((track) => ({ slug: track.slug, name: track.name }));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Emails</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Pick a template to edit its letter and the rules that fire it. Everything stays off until you turn a template and its rule on.
        </p>
      </header>
      {params.error === "invalid" ? <p className="text-sm text-warning">Use a key, a subject, and a body.</p> : null}
      {params.error === "exists" ? <p className="text-sm text-warning">That template key is already in use.</p> : null}
      {params.error === "stage" ? <p className="text-sm text-warning">A stage-entered rule needs a stage.</p> : null}
      {params.error === "rule" ? <p className="text-sm text-warning">Choose a template and an event.</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {templates.map((template) => {
          const active = selected?.id === template.id;
          return (
            <Link
              key={template.id}
              href={templateHref(template.key, params.error)}
              className={`rounded-xl border bg-card p-3 shadow-[0_1px_0_rgba(28,25,21,0.04)] ${
                active ? "border-accent ring-2 ring-accent/25" : "border-border hover:border-[#c9bfb0]"
              } ${template.active ? "" : "opacity-60"}`}
              aria-current={active ? "true" : undefined}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{templateTitle(template.key)}</p>
                <span className="flex shrink-0 items-center gap-1">
                  <Badge variant={template.audience === "internal" ? "muted" : "accentOutline"}>{audienceLabel(template.audience)}</Badge>
                  <Badge variant={template.active ? "accent" : "neutral"}>{template.active ? "On" : "Off"}</Badge>
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-muted">{template.subject}</p>
            </Link>
          );
        })}
        <Link
          href={templateHref("new", params.error)}
          className={`flex min-h-24 items-center justify-center rounded-xl border border-dashed p-3 text-sm font-medium ${
            creating ? "border-accent bg-card ring-2 ring-accent/25" : "border-border text-muted hover:border-[#c9bfb0]"
          }`}
          aria-current={creating ? "true" : undefined}
        >
          New template
        </Link>
      </div>

      {creating ? (
        <Card className="p-4">
          <h2 className="font-semibold">New template</h2>
          <div className="mt-3">
            <EmailTemplateForm />
          </div>
        </Card>
      ) : selected ? (
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{templateTitle(selected.key)}</h2>
              <p className="text-sm text-muted">{selected.key}</p>
            </div>
            <form action={toggleTemplateAction} className="flex items-center gap-2">
              <input name="id" type="hidden" value={selected.id} />
              <Badge variant={selected.active ? "accent" : "neutral"}>{selected.active ? "On" : "Off"}</Badge>
              <Button type="submit" variant="outline">
                {selected.active ? "Turn off" : "Turn on"}
              </Button>
            </form>
          </div>
          <EmailTemplateForm key={selected.id} template={selected} />
          <div>
            <h3 className="text-sm font-medium">Rules</h3>
            <ul className="mt-2 space-y-3">
              {selected.rules.map((rule) => (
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
                  <EmailRuleForm key={rule.id} rule={rule} stages={stages} templateId={selected.id} tracks={tracks} />
                </li>
              ))}
            </ul>
            <EmailRuleForm key={`${selected.id}-new`} stages={stages} templateId={selected.id} tracks={tracks} />
          </div>
        </Card>
      ) : (
        <p className="text-sm text-muted">Choose a template from the list, or add a new one.</p>
      )}
    </div>
  );
}

function templateHref(key: string, error?: string) {
  const params = new URLSearchParams({ template: key });
  if (error) params.set("error", error);
  return `/settings/emails?${params.toString()}`;
}

function templateTitle(key: string) {
  const words = key.split("_").filter(Boolean);
  if (words.length === 0) return key;
  const [first, ...rest] = words;
  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(" ");
}
