import { applyFieldValue, emptyApplicant, type MappedApplicant } from "@/lib/map-answers";

const HEADER_ALIASES: Record<string, string> = {
  name: "name",
  full_name: "name",
  applicant_name: "name",
  email: "email",
  email_address: "email",
  phone: "phone",
  phone_number: "phone",
  school: "school",
  university: "school",
  college: "school",
  grad_date: "grad_date",
  graduation: "grad_date",
  graduation_date: "grad_date",
  city: "city",
  state: "state",
  location: "city_state",
  city_state: "city_state",
  us_based: "us_based",
  us: "us_based",
  based_in_us: "us_based",
  github: "github_url",
  github_url: "github_url",
  linkedin: "linkedin_url",
  linkedin_url: "linkedin_url",
  portfolio: "portfolio_url",
  portfolio_url: "portfolio_url",
  website: "portfolio_url",
  position: "position_slug",
  position_slug: "position_slug",
  role: "position_slug",
  stage: "stage",
  note: "note",
  notes: "note",
};

export function parseCsv(text: string) {
  const source = text.replace(/^\uFEFF/, "");
  const table: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      table.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    table.push(row);
  }

  const nonempty = table.filter((line) => line.some((value) => value.trim() !== ""));
  if (nonempty.length === 0) return { headers: [] as string[], rows: [] as string[][] };
  return {
    headers: nonempty[0].map((header) => header.trim()),
    rows: nonempty.slice(1),
  };
}

export function normalizeHeader(header: string) {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function suggestField(header: string) {
  return HEADER_ALIASES[normalizeHeader(header)] ?? "";
}

export function mapCsvRows(input: {
  headers: string[];
  rows: string[][];
  mapping: Record<string, string>;
}) {
  return input.rows.map((row) => {
    const applicant = emptyApplicant();
    input.headers.forEach((header, index) => {
      const field = input.mapping[header];
      if (!field) return;
      applyFieldValue(applicant, field, row[index] ?? "");
    });
    return applicant;
  });
}

export function dedupeApplicants(rows: MappedApplicant[]) {
  const order: string[] = [];
  const byEmail = new Map<string, MappedApplicant>();
  const duplicateEmails = new Set<string>();
  let skipped = 0;

  for (const row of rows) {
    const email = row.email?.trim().toLowerCase() ?? "";
    if (!email || !row.name?.trim()) {
      skipped += 1;
      continue;
    }
    const existing = byEmail.get(email);
    if (!existing) {
      order.push(email);
      byEmail.set(email, { ...row, email, name: row.name.trim() });
      continue;
    }
    duplicateEmails.add(email);
    byEmail.set(email, mergeApplicants(existing, { ...row, email }));
  }

  return {
    rows: order.map((email) => byEmail.get(email)!),
    duplicateEmails: [...duplicateEmails],
    skipped,
  };
}

function mergeApplicants(current: MappedApplicant, next: MappedApplicant): MappedApplicant {
  return {
    name: next.name || current.name,
    email: current.email,
    phone: next.phone || current.phone,
    school: next.school || current.school,
    gradDate: next.gradDate || current.gradDate,
    city: next.city || current.city,
    state: next.state || current.state,
    usBased: next.usBased === null ? current.usBased : next.usBased,
    githubUrl: next.githubUrl || current.githubUrl,
    linkedinUrl: next.linkedinUrl || current.linkedinUrl,
    portfolioUrl: next.portfolioUrl || current.portfolioUrl,
    positionSlug: next.positionSlug || current.positionSlug,
    stageKey: next.stageKey || current.stageKey,
    note: [current.note, next.note].filter(Boolean).join("\n") || null,
    answers: { ...current.answers, ...next.answers },
    resumeUrls: next.resumeUrls.length ? next.resumeUrls : current.resumeUrls,
  };
}
