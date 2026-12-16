"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EMAIL_AUDIENCES, MERGE_FIELDS, SAMPLE_MERGE_VALUES, audienceLabel, renderTemplate } from "@/lib/email";
import { saveTemplateAction } from "@/server/email-actions";

export function EmailTemplateForm({
  template,
}: {
  template?: { id: string; key: string; subject: string; body: string; audience?: string };
}) {
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  return (
    <form action={saveTemplateAction} className="space-y-3">
      {template ? <input name="id" type="hidden" value={template.id} /> : null}
      <label className="block">
        <Label>Key</Label>
        <Input name="key" defaultValue={template?.key ?? ""} placeholder="application_received" required />
      </label>
      <label className="block">
        <Label>Sends to</Label>
        <select
          name="audience"
          aria-label="Sends to"
          defaultValue={template?.audience === "internal" ? "internal" : "applicant"}
          className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm"
        >
          {EMAIL_AUDIENCES.map((audience) => (
            <option key={audience} value={audience}>
              {audienceLabel(audience)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <Label>Subject</Label>
        <Input name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} required />
      </label>
      <label className="block">
        <Label>Body</Label>
        <Textarea name="body" value={body} onChange={(event) => setBody(event.target.value)} required />
      </label>
      <div className="rounded-md bg-[#f7f3ea] p-3 text-sm">
        <p className="text-xs tracking-wide text-muted uppercase">Preview</p>
        <p className="mt-2 font-medium">{renderTemplate(subject, SAMPLE_MERGE_VALUES) || "Subject preview"}</p>
        <pre className="mt-2 whitespace-pre-wrap font-sans">{renderTemplate(body, SAMPLE_MERGE_VALUES) || "Body preview"}</pre>
      </div>
      <p className="text-xs text-muted">
        Variables: {MERGE_FIELDS.map((field) => `{{${field}}}`).join(", ")}
      </p>
      <Button type="submit" variant="outline">
        {template ? "Save template" : "Create template"}
      </Button>
    </form>
  );
}
