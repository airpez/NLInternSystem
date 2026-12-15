"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

type Field = {
  key: string;
  label: string;
  helpText: string | null;
  fieldType: string;
  required: boolean;
  options: string[];
};

export function PublicApplicationForm({
  slug,
  submissionId,
  fields,
  action,
}: {
  slug: string;
  submissionId: string;
  fields: Field[];
  action: (previous: { errors: string[] } | null, formData: FormData) => Promise<{ errors: string[] }>;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="mt-8 space-y-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="submissionId" value={submissionId} />
      <label className="absolute -left-[9999px]" aria-hidden="true">
        Company
        <input name="company" tabIndex={-1} autoComplete="off" />
      </label>
      {fields.map((field) => (
        <label key={field.key} className="block text-sm">
          <span className="mb-1 block font-medium">
            {field.label}
            {field.required ? " *" : ""}
          </span>
          {field.helpText ? <span className="mb-1 block text-muted">{field.helpText}</span> : null}
          <FieldControl field={field} />
        </label>
      ))}
      {state?.errors.length ? (
        <ul className="list-disc pl-5 text-sm text-warning">
          {state.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      <Button disabled={pending} type="submit" className="w-full sm:w-auto">
        {pending ? "Sending…" : "Submit application"}
      </Button>
    </form>
  );
}

function FieldControl({ field }: { field: Field }) {
  const common = "w-full rounded-md border border-border bg-white px-3 py-2 text-base";
  if (field.fieldType === "long_text") return <textarea name={field.key} required={field.required} className={`${common} min-h-28`} />;
  if (field.fieldType === "select") {
    return (
      <select name={field.key} required={field.required} className={common} defaultValue="">
        <option value="">Choose</option>
        {field.options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    );
  }
  if (field.fieldType === "checkbox") return <input name={field.key} type="checkbox" className="h-4 w-4" />;
  if (field.fieldType === "file") return <input name={field.key} type="file" accept=".pdf,.docx,application/pdf" required={field.required} className="block w-full text-sm" />;
  const type = field.fieldType === "email" || field.fieldType === "url" || field.fieldType === "date" || field.fieldType === "number" ? field.fieldType : "text";
  return <input name={field.key} type={type} required={field.required} className={common} />;
}
