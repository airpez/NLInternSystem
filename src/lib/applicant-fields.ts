export type ResumeAttached = "yes" | "no" | "opened";

export function parseHandScore(raw: string): { handScore: number | null; error: string | null } {
  const text = raw.trim();
  if (!text) return { handScore: null, error: null };
  if (!/^[1-5]$/.test(text)) {
    return { handScore: null, error: `score must be an integer from 1 to 5 (got ${text})` };
  }
  return { handScore: Number(text), error: null };
}

export function parseResumeAttached(raw: string): {
  resumeAttached: ResumeAttached | null;
  error: string | null;
} {
  const text = raw.trim().toLowerCase();
  if (!text) return { resumeAttached: null, error: null };
  if (text === "yes" || text === "no" || text === "opened") {
    return { resumeAttached: text, error: null };
  }
  return { resumeAttached: null, error: `resume_attached must be yes, no, or opened (got ${raw.trim()})` };
}

export function parseAppliedDate(raw: string): { appliedDate: string | null; error: string | null } {
  const text = raw.trim();
  if (!text) return { appliedDate: null, error: null };
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) {
    const date = `${iso[1]}-${iso[2]}-${iso[3]}`;
    if (!isRealDate(date)) return { appliedDate: null, error: `applied_date is not a real date (${text})` };
    return { appliedDate: date, error: null };
  }
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (us) {
    const date = `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
    if (!isRealDate(date)) return { appliedDate: null, error: `applied_date is not a real date (${text})` };
    return { appliedDate: date, error: null };
  }
  return { appliedDate: null, error: `applied_date must be YYYY-MM-DD or M/D/YYYY (got ${text})` };
}

export function parseEmailList(raw: string) {
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const email = part.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
  }
  return emails;
}

export function rowFieldErrors(row: {
  handScoreError: string | null;
  resumeAttachedError: string | null;
  appliedDateError: string | null;
}) {
  return [row.handScoreError, row.resumeAttachedError, row.appliedDateError].filter(
    (issue): issue is string => Boolean(issue),
  );
}

function isRealDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
