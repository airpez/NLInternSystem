export const FORM_FIELD_TYPES = [
  "text",
  "long_text",
  "email",
  "phone",
  "url",
  "select",
  "multi_select",
  "checkbox",
  "date",
  "number",
  "file",
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export const FORM_MAP_TARGETS = [
  "name",
  "email",
  "phone",
  "school",
  "year_or_grad",
  "major",
  "based_in",
  "us_based",
  "key_skills",
  "url_1",
  "url_2",
  "url_3",
  "linkedin_url",
  "github_url",
  "portfolio_url",
  "resume",
] as const;

export type FormMapTarget = (typeof FORM_MAP_TARGETS)[number];

export type FormFieldInput = {
  key: string;
  label: string;
  helpText?: string | null;
  fieldType: string;
  required: boolean;
  options?: string[] | null;
  mapsTo?: string | null;
};

const WINDOW_MS = 60_000;
const MAX_SUBMITS = 5;
const hits = new Map<string, number[]>();

export function defaultInternshipFields(): FormFieldInput[] {
  return [
    { key: "name", label: "Name", fieldType: "text", required: true, mapsTo: "name" },
    { key: "email", label: "Email", fieldType: "email", required: true, mapsTo: "email" },
    { key: "phone", label: "Phone", fieldType: "phone", required: false, mapsTo: "phone" },
    { key: "school", label: "School", fieldType: "text", required: true, mapsTo: "school" },
    { key: "year_or_grad", label: "Year or graduation", fieldType: "text", required: false, mapsTo: "year_or_grad" },
    { key: "major", label: "Major", fieldType: "text", required: false, mapsTo: "major" },
    { key: "based_in", label: "Based in", fieldType: "text", required: true, mapsTo: "based_in" },
    { key: "us_based", label: "Based in the US?", fieldType: "select", required: true, options: ["yes", "no", "unknown"], mapsTo: "us_based" },
    { key: "key_skills", label: "Key skills", fieldType: "long_text", required: false, mapsTo: "key_skills" },
    { key: "url_1", label: "Link", fieldType: "url", required: false, mapsTo: "url_1" },
    { key: "resume", label: "Resume", helpText: "PDF or DOCX, up to 10 MB.", fieldType: "file", required: false, mapsTo: "resume" },
    { key: "why", label: "Why Next Layer?", fieldType: "long_text", required: true, mapsTo: null },
  ];
}

export function fieldMapFromFields(fields: { key: string; mapsTo?: string | null }[]) {
  const map: Record<string, string> = {};
  for (const field of fields) {
    if (field.mapsTo) map[field.key] = field.mapsTo;
  }
  return map;
}

export function validateSubmission(fields: FormFieldInput[], values: Record<string, string>, hasFile: boolean) {
  const errors: string[] = [];
  const answers: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.fieldType === "file") {
      if (field.required && !hasFile) errors.push(`${field.label} is required.`);
      continue;
    }
    const raw = (values[field.key] ?? "").trim();
    if (field.fieldType === "checkbox") {
      answers[field.key] = raw === "on" || raw === "true" || raw === "yes";
      if (field.required && answers[field.key] !== true) errors.push(`${field.label} is required.`);
      continue;
    }
    if (field.required && !raw) errors.push(`${field.label} is required.`);
    if (raw && field.fieldType === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) errors.push(`${field.label} must be an email.`);
    if (raw && field.fieldType === "url" && !/^https?:\/\//i.test(raw)) errors.push(`${field.label} must start with http:// or https://.`);
    if (raw && field.fieldType === "number" && Number.isNaN(Number(raw))) errors.push(`${field.label} must be a number.`);
    if (raw && (field.fieldType === "select" || field.fieldType === "multi_select")) {
      const allowed = field.options ?? [];
      const chosen = field.fieldType === "multi_select" ? raw.split(",").map((part) => part.trim()).filter(Boolean) : [raw];
      if (allowed.length && chosen.some((choice) => !allowed.includes(choice))) errors.push(`${field.label} has an unknown option.`);
      answers[field.key] = field.fieldType === "multi_select" ? chosen : raw;
      continue;
    }
    if (raw) answers[field.key] = raw;
  }
  return { ok: errors.length === 0, errors, answers };
}

/** Pick a form field key from a label. A taken base becomes base_2, base_3, and so on. */
export function uniqueFormFieldKey(label: string, existingKeys: Iterable<string>) {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "question";
  const taken = new Set(existingKeys);
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}_${suffix}`)) suffix += 1;
  return `${base}_${suffix}`;
}

/** Keep the existing sort numbers and assign them in the new order. Same result as the up and down swaps. */
export function reassignedSortOrders(
  rows: { id: string; sortOrder: number }[],
  orderedIds: string[],
): { id: string; sortOrder: number }[] | null {
  if (orderedIds.length !== rows.length) return null;
  if (new Set(orderedIds).size !== orderedIds.length) return null;
  const known = new Set(rows.map((row) => row.id));
  if (orderedIds.some((id) => !known.has(id))) return null;
  const orders = rows.map((row) => row.sortOrder).sort((a, b) => a - b);
  return orderedIds.map((id, index) => ({ id, sortOrder: orders[index] ?? index }));
}

export function allowFormSubmit(key: string, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_SUBMITS) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}
