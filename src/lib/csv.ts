import { applicantDedupeKey, applicantDedupeLabel, rowFieldErrors } from "@/lib/applicant-fields";
import { applyFieldValue, emptyApplicant, finalizeApplicant, type MappedApplicant } from "@/lib/map-answers";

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
  score: "hand_score",
  hand_score: "hand_score",
  year_or_grad: "year_or_grad",
  major: "major",
  based_in: "based_in",
  key_skills: "key_skills",
  notable_work: "notable_work",
  resume_attached: "resume_attached",
  why_this_score: "why_this_score",
  applied_date: "applied_date",
  emails: "emails",
  url_1: "url_1",
  url_2: "url_2",
  url_3: "url_3",
  email_text: "email_text",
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
    return finalizeApplicant(applicant);
  });
}

export function dedupeApplicants(rows: MappedApplicant[]) {
  const order: string[] = [];
  const byKey = new Map<string, MappedApplicant>();
  const duplicateEmails = new Set<string>();
  let skipped = 0;

  for (const row of rows) {
    const key = applicantDedupeKey(row);
    if (!key || !row.name?.trim()) {
      skipped += 1;
      continue;
    }
    const email = row.email?.trim().toLowerCase() || null;
    const next = { ...row, email, name: row.name.trim() };
    const existing = byKey.get(key);
    if (!existing) {
      order.push(key);
      byKey.set(key, next);
      continue;
    }
    duplicateEmails.add(applicantDedupeLabel(existing));
    byKey.set(key, mergeApplicants(existing, next));
  }

  return {
    rows: order.map((key) => byKey.get(key)!),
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
    usBased: next.usBasedProvided === "explicit" ? next.usBased : next.usBased ?? current.usBased,
    usBasedProvided: next.usBasedProvided === "absent" ? current.usBasedProvided : next.usBasedProvided,
    githubUrl: next.githubUrl || current.githubUrl,
    linkedinUrl: next.linkedinUrl || current.linkedinUrl,
    portfolioUrl: next.portfolioUrl || current.portfolioUrl,
    positionSlug: next.positionSlug || current.positionSlug,
    stageKey: next.stageKey || current.stageKey,
    note: [current.note, next.note].filter(Boolean).join("\n") || null,
    handScore: next.handScore ?? current.handScore,
    handScoreError: next.handScoreError ?? current.handScoreError,
    yearOrGrad: next.yearOrGrad || current.yearOrGrad,
    major: next.major || current.major,
    basedIn: next.basedIn || current.basedIn,
    keySkills: next.keySkills || current.keySkills,
    notableWork: next.notableWork || current.notableWork,
    resumeAttached: next.resumeAttached ?? current.resumeAttached,
    whyThisScore: next.whyThisScore || current.whyThisScore,
    appliedDate: next.appliedDate ?? current.appliedDate,
    appliedDateError: next.appliedDateError ?? current.appliedDateError,
    emails: mergeEmails(current.email, current.emails, next.emails),
    url1: next.url1 || current.url1,
    url2: next.url2 || current.url2,
    url3: next.url3 || current.url3,
    emailText: next.emailText || current.emailText,
    locationFromBasedIn: next.locationFromBasedIn || current.locationFromBasedIn,
    answers: { ...current.answers, ...next.answers },
    resumeUrls: next.resumeUrls.length ? next.resumeUrls : current.resumeUrls,
  };
}

export function partitionImportRows(rows: MappedApplicant[]) {
  const valid: MappedApplicant[] = [];
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const issues = rowFieldErrors(row);
    if (issues.length === 0) {
      valid.push(row);
      return;
    }
    const who = row.email || row.name || `row ${index + 2}`;
    errors.push(`${who}: ${issues.join("; ")}`);
  });
  return { valid, errors };
}

function mergeEmails(primary: string | null, current: string[], next: string[]) {
  if (next.length === 0) return current;
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const email of [primary, ...current, ...next]) {
    const normalized = email?.trim().toLowerCase() ?? "";
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    merged.push(normalized);
  }
  return merged;
}
