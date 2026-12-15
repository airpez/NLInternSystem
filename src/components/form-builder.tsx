"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { FORM_FIELD_TYPES, FORM_MAP_TARGETS } from "@/lib/native-form";
import {
  addFormFieldAction,
  createTemplateFormAction,
  deleteFormFieldAction,
  moveFormFieldAction,
  setFormStatusAction,
} from "@/server/form-actions";

type FieldRow = {
  id: string;
  sortOrder: number;
  key: string;
  label: string;
  helpText: string | null;
  fieldType: string;
  required: boolean;
  mapsTo: string | null;
};

export function FormBuilder({
  positionId,
  positionSlug,
  form,
  fields,
}: {
  positionId: string;
  positionSlug: string;
  form: { id: string; title: string; status: string; publicSlug: string; intro: string | null } | null;
  fields: FieldRow[];
}) {
  const [copied, setCopied] = useState(false);
  if (!form) {
    return (
      <form action={createTemplateFormAction.bind(null, positionId)}>
        <Button type="submit">Start from the internship template</Button>
      </form>
    );
  }
  const publicPath = `/apply/${form.publicSlug}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{form.title}</p>
          <p className="text-sm text-muted">Status: {form.status}</p>
        </div>
        <div className="flex gap-2">
          {form.status === "published" ? (
            <form action={setFormStatusAction.bind(null, form.id, "draft")}>
              <Button type="submit" variant="outline">Unpublish</Button>
            </form>
          ) : (
            <form action={setFormStatusAction.bind(null, form.id, "published")}>
              <Button type="submit">Publish</Button>
            </form>
          )}
          <form action={setFormStatusAction.bind(null, form.id, "closed")}>
            <Button type="submit" variant="outline">Close</Button>
          </form>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Public URL</span>
        <code>{publicPath}</code>
        <button
          type="button"
          className="underline"
          onClick={async () => {
            await navigator.clipboard.writeText(`${window.location.origin}${publicPath}`);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <ol className="space-y-2">
        {fields.map((field, index) => (
          <li key={field.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
            <div>
              <p className="font-medium">{field.label}{field.required ? " *" : ""}</p>
              <p className="text-muted">{field.fieldType}{field.mapsTo ? ` → ${field.mapsTo}` : " → answers only"}</p>
            </div>
            <div className="flex gap-2">
              {index > 0 ? (
                <form action={moveFormFieldAction.bind(null, form.id, field.id, "up")}><Button type="submit" variant="outline">Up</Button></form>
              ) : null}
              {index < fields.length - 1 ? (
                <form action={moveFormFieldAction.bind(null, form.id, field.id, "down")}><Button type="submit" variant="outline">Down</Button></form>
              ) : null}
              <form action={deleteFormFieldAction.bind(null, form.id, field.id)}><Button type="submit" variant="outline">Delete</Button></form>
            </div>
          </li>
        ))}
      </ol>
      <form action={addFormFieldAction.bind(null, form.id)} className="grid gap-2 md:grid-cols-4">
        <input name="label" aria-label="Field label" placeholder="Label" required className="h-9 rounded-md border border-border px-3 text-sm" />
        <select name="fieldType" aria-label="Field type" className="h-9 rounded-md border border-border px-3 text-sm">
          {FORM_FIELD_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <select name="mapsTo" aria-label="Maps to" className="h-9 rounded-md border border-border px-3 text-sm">
          <option value="">Answers only</option>
          {FORM_MAP_TARGETS.map((target) => <option key={target} value={target}>{target}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input name="required" type="checkbox" /> Required
        </label>
        <Button type="submit">Add field</Button>
      </form>
      <p className="text-xs text-muted">Preview the public page at {publicPath} after you publish. Position: {positionSlug}</p>
    </div>
  );
}
