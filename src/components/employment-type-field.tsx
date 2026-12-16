"use client";

import { EMPLOYMENT_TYPES, EMPLOYMENT_LABELS, type EmploymentType } from "@/lib/employment-type";

const selectClass = "h-9 rounded-md border border-border bg-white px-3 text-sm";

export function EmploymentTypeField({
  action,
  value,
  tab,
  slug,
}: {
  action: (formData: FormData) => void;
  value: EmploymentType;
  tab: string;
  slug: string;
}) {
  return (
    <form action={action} className="flex items-center gap-2">
      <input name="slug" type="hidden" value={slug} />
      <input name="tab" type="hidden" value={tab} />
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted">Employment</span>
        <select
          aria-label="Employment type"
          className={selectClass}
          defaultValue={value}
          name="employmentType"
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          {EMPLOYMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {EMPLOYMENT_LABELS[type]}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}
