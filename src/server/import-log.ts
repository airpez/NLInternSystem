import { randomBytes } from "node:crypto";

import type { MappedApplicant } from "@/lib/map-answers";

export const CSV_TEMPLATE_FIELDS: { header: string; field: string }[] = [
  { header: "score", field: "hand_score" },
  { header: "name", field: "name" },
  { header: "school", field: "school" },
  { header: "year_or_grad", field: "year_or_grad" },
  { header: "major", field: "major" },
  { header: "based_in", field: "based_in" },
  { header: "us_based", field: "us_based" },
  { header: "key_skills", field: "key_skills" },
  { header: "notable_work", field: "notable_work" },
  { header: "resume_attached", field: "resume_attached" },
  { header: "why_this_score", field: "why_this_score" },
  { header: "applied_date", field: "applied_date" },
  { header: "emails", field: "emails" },
  { header: "url_1", field: "url_1" },
  { header: "url_2", field: "url_2" },
  { header: "url_3", field: "url_3" },
  { header: "email_text", field: "email_text" },
  { header: "phone", field: "phone" },
];

export type ImportRowError = { row: number; field: string; reason: string };

export type ImportDebugSummary = {
  id: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  fileName: string;
  fileSize: number;
  rowCount: number;
  adminEmail: string;
  counts: { created: number; updated: number; skipped: number; error: number };
  ignoredHeaders: string[];
  missingFields: string[];
  errors: ImportRowError[];
};

type ComparableApplicant = {
  name: string;
  email: string | null;
  phone: string | null;
  school: string | null;
  gradDate: string | null;
  city: string | null;
  state: string | null;
  usBased: boolean | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  handScore: number | null;
  yearOrGrad: string | null;
  major: string | null;
  basedIn: string | null;
  keySkills: string | null;
  notableWork: string | null;
  resumeAttached: string | null;
  whyThisScore: string | null;
  appliedDate: string | null;
  emails: string[] | null;
  url1: string | null;
  url2: string | null;
  url3: string | null;
  emailText: string | null;
};

const SECRET_NAME = "(?:DATABASE_URL|SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE|SECRET|TOKEN|PASSWORD|API_KEY)[A-Z0-9_]*";

export function redactImportText(value: string) {
  return value
    .replace(/(?:\+\d{1,3}[\s.-]*)?(?:\(\d{3}\)|\d{3})[\s.-]*\d{3}[\s.-]*\d{4}/g, (match) => {
      const digits = match.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) return match;
      return `***-***-${digits.slice(-4)}`;
    })
    .replace(/email_text["']?\s*[:=]\s*"(?:\\.|[^"\\])*"/gi, 'email_text="[redacted]"')
    .replace(/email_text["']?\s*[:=]\s*\S+/gi, "email_text=[redacted]")
    .replace(/(?:extracted_text|resume_text|resumeText)["']?\s*[:=].*/gi, (match) => {
      const name = match.split(/["']?\s*[:=]/)[0];
      return `${name}=[redacted]`;
    })
    .replace(/whsec_[A-Za-z0-9+/=_-]+/g, "whsec_[redacted]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted-token]")
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted-url]")
    .replace(new RegExp(`\\b${SECRET_NAME}\\s*=\\s*\\S+`, "gi"), (match) => `${match.split("=")[0]}=[redacted]`);
}

export function describeHeaderMapping(headers: string[], mapping: Record<string, string>) {
  const mapped = headers.map((header) => ({ header, field: mapping[header]?.trim() ?? "" }));
  const ignored = mapped.filter((item) => !item.field).map((item) => item.header);
  const used = new Set(mapped.map((item) => item.field).filter(Boolean));
  const missing = CSV_TEMPLATE_FIELDS.filter((item) => !used.has(item.field)).map((item) => item.header);
  return { mapped, ignored, missing };
}

export function fieldErrorDetail(message: string): { field: string; reason: string } {
  const score = message.match(/score must be an integer from 1 to 5 \(got ([^)]+)\)/);
  if (score) return { field: "hand_score", reason: `out of range: ${score[1]}` };
  if (message.includes("applied_date")) return { field: "applied_date", reason: "unreadable date" };
  return { field: "row", reason: message };
}

export function usBasedLogValue(value: boolean | null) {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "unknown";
}

export function changedFieldNames(existing: ComparableApplicant, incoming: MappedApplicant) {
  const names: string[] = [];
  const text = (field: string, next: string | null, current: string | null) => {
    if (next === null) return;
    if (next !== current) names.push(field);
  };
  const trimmedName = incoming.name?.trim() || null;
  if (trimmedName && trimmedName !== existing.name) names.push("name");
  if (!existing.email && incoming.email) names.push("email");
  text("phone", incoming.phone, existing.phone);
  text("school", incoming.school, existing.school);
  text("grad_date", incoming.gradDate, existing.gradDate);
  text("city", incoming.city, existing.city);
  text("state", incoming.state, existing.state);
  if (
    (incoming.usBasedProvided === "explicit" || incoming.usBased !== null) &&
    incoming.usBased !== existing.usBased
  ) {
    names.push("us_based");
  }
  text("github_url", incoming.githubUrl, existing.githubUrl);
  text("linkedin_url", incoming.linkedinUrl, existing.linkedinUrl);
  text("portfolio_url", incoming.portfolioUrl, existing.portfolioUrl);
  if (incoming.handScore !== null && incoming.handScore !== existing.handScore) names.push("hand_score");
  text("year_or_grad", incoming.yearOrGrad, existing.yearOrGrad);
  text("major", incoming.major, existing.major);
  text("based_in", incoming.basedIn, existing.basedIn);
  text("key_skills", incoming.keySkills, existing.keySkills);
  text("notable_work", incoming.notableWork, existing.notableWork);
  text("resume_attached", incoming.resumeAttached, existing.resumeAttached);
  text("why_this_score", incoming.whyThisScore, existing.whyThisScore);
  text("applied_date", incoming.appliedDate, existing.appliedDate);
  text("url_1", incoming.url1, existing.url1);
  text("url_2", incoming.url2, existing.url2);
  text("url_3", incoming.url3, existing.url3);
  text("email_text", incoming.emailText, existing.emailText);
  if (incoming.emails.length) {
    const current = [...(existing.emails ?? [])].sort().join(",");
    const next = [...new Set([existing.email, incoming.email, ...incoming.emails].map((email) => email?.trim().toLowerCase() ?? "").filter(Boolean))]
      .sort()
      .join(",");
    if (next !== current) names.push("emails");
  }
  return names;
}

export function createImportLog(input?: { id?: string; now?: () => Date }) {
  const id = input?.id ?? randomBytes(3).toString("hex");
  const now = input?.now ?? (() => new Date());
  const started = now();
  const counts = { created: 0, updated: 0, skipped: 0, error: 0 };
  const errors: ImportRowError[] = [];
  let ignoredHeaders: string[] = [];
  let missingFields: string[] = [];
  let fileName = "";
  let fileSize = 0;
  let rowCount = 0;
  let adminEmail = "";

  function emit(message: string) {
    console.log(redactImportText(`[import ${id}] ${message}`));
  }

  return {
    id,
    counts,
    errors,
    emit,
    start(meta: { adminEmail?: string; fileName?: string; fileSize?: number; rowCount?: number }) {
      adminEmail = meta.adminEmail ?? "";
      fileName = meta.fileName ?? "";
      fileSize = meta.fileSize ?? 0;
      rowCount = meta.rowCount ?? 0;
      emit(
        `start at=${started.toISOString()} admin=${adminEmail || "unknown"} file=${fileName || "unknown"} bytes=${fileSize} rows=${rowCount}`,
      );
    },
    mapping(headers: string[], mapping: Record<string, string>) {
      const described = describeHeaderMapping(headers, mapping);
      ignoredHeaders = described.ignored;
      missingFields = described.missing;
      for (const item of described.mapped) {
        emit(item.field ? `header ${item.header} -> ${item.field}` : `header ${item.header} -> ignored`);
      }
      for (const header of described.missing) emit(`missing template field ${header}`);
    },
    row(message: string) {
      emit(message);
    },
    recordError(error: ImportRowError) {
      counts.error += 1;
      if (errors.length < 20) errors.push({ ...error, reason: redactImportText(error.reason) });
    },
    recordCreated() {
      counts.created += 1;
    },
    recordUpdated() {
      counts.updated += 1;
    },
    recordSkipped() {
      counts.skipped += 1;
    },
    file(meta: { fileName: string; size: number; upload: string; extraction: string; chars?: number }) {
      const chars = meta.chars === undefined ? "" : ` chars=${meta.chars}`;
      emit(`file ${meta.fileName} bytes=${meta.size} upload=${meta.upload} extraction=${meta.extraction}${chars}`);
    },
    warn(message: string) {
      emit(`warning ${message}`);
    },
    finish(): ImportDebugSummary {
      const finished = now();
      const summary: ImportDebugSummary = {
        id,
        startedAt: started.toISOString(),
        finishedAt: finished.toISOString(),
        durationMs: Math.max(0, finished.getTime() - started.getTime()),
        fileName,
        fileSize,
        rowCount,
        adminEmail,
        counts: { ...counts },
        ignoredHeaders,
        missingFields,
        errors: errors.slice(0, 20),
      };
      emit(
        `summary created=${counts.created} updated=${counts.updated} skipped=${counts.skipped} error=${counts.error} duration_ms=${summary.durationMs}`,
      );
      emit(`end at=${summary.finishedAt}`);
      return summary;
    },
  };
}

export type ImportLog = ReturnType<typeof createImportLog>;
