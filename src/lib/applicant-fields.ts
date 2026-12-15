export function parseHandScore(raw: string): { handScore: number | null; error: string | null } {
  const text = raw.trim();
  if (!text) return { handScore: null, error: null };
  if (!/^[1-5]$/.test(text)) {
    return { handScore: null, error: `score must be an integer from 1 to 5 (got ${text})` };
  }
  return { handScore: Number(text), error: null };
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
  appliedDateError: string | null;
}) {
  return [row.handScoreError, row.appliedDateError].filter((issue): issue is string => Boolean(issue));
}

export function applicantDedupeKey(row: {
  email: string | null;
  name: string | null;
  appliedDate: string | null;
}) {
  const email = row.email?.trim().toLowerCase() ?? "";
  if (email) return `email:${email}`;
  const name = row.name?.trim().toLowerCase() ?? "";
  if (!name) return null;
  return `name:${name}|${row.appliedDate ?? ""}`;
}

export function applicantDedupeLabel(row: {
  email: string | null;
  name: string | null;
  appliedDate: string | null;
}) {
  if (row.email?.trim()) return row.email.trim().toLowerCase();
  const name = row.name?.trim() || "Unnamed";
  return `${name} (${row.appliedDate ?? "no date"})`;
}

function isRealDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
