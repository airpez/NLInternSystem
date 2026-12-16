import {
  parseAppliedDate,
  parseEmailList,
  parseHandScore,
} from "@/lib/applicant-fields";
import { inferUsBased } from "@/lib/us-based";

export const PROFILE_FIELDS = [
  "name",
  "email",
  "phone",
  "school",
  "grad_date",
  "city",
  "state",
  "city_state",
  "us_based",
  "github_url",
  "linkedin_url",
  "portfolio_url",
  "links",
  "resume",
  "position_slug",
  "stage",
  "note",
  "hand_score",
  "year_or_grad",
  "major",
  "based_in",
  "key_skills",
  "notable_work",
  "resume_attached",
  "why_this_score",
  "applied_date",
  "emails",
  "url_1",
  "url_2",
  "url_3",
  "email_text",
] as const;

export type ProfileField = (typeof PROFILE_FIELDS)[number];

export type MappedApplicant = {
  name: string | null;
  email: string | null;
  phone: string | null;
  school: string | null;
  gradDate: string | null;
  city: string | null;
  state: string | null;
  usBased: boolean | null;
  usBasedProvided: "absent" | "blank" | "explicit";
  githubUrl: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  positionSlug: string | null;
  stageKey: string | null;
  note: string | null;
  handScore: number | null;
  handScoreError: string | null;
  yearOrGrad: string | null;
  major: string | null;
  basedIn: string | null;
  keySkills: string | null;
  notableWork: string | null;
  resumeAttached: string | null;
  whyThisScore: string | null;
  appliedDate: string | null;
  appliedDateError: string | null;
  emails: string[];
  url1: string | null;
  url2: string | null;
  url3: string | null;
  emailText: string | null;
  locationFromBasedIn: boolean;
  answers: Record<string, unknown>;
  resumeUrls: string[];
};

export function parseUsBased(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
    return null;
  }
  if (Array.isArray(value)) return parseUsBased(value[0]);
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (["yes", "y", "true", "1", "us", "usa"].includes(normalized)) return true;
  if (["no", "n", "false", "0", "non-us", "international"].includes(normalized)) return false;
  return null;
}

export function splitCityState(value: string) {
  const parts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return { city: parts[0], state: parts.slice(1).join(", ") };
  }
  return { city: value.trim() || null, state: null as string | null };
}

export function classifyLink(url: string): "githubUrl" | "linkedinUrl" | "portfolioUrl" {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "github.com") return "githubUrl";
    if (host === "linkedin.com" || host.endsWith(".linkedin.com")) return "linkedinUrl";
  } catch {
    return "portfolioUrl";
  }
  return "portfolioUrl";
}

export function resumeUrlsFrom(value: unknown): string[] {
  const urls: string[] = [];
  const push = (item: unknown) => {
    if (typeof item !== "string") return;
    const trimmed = item.trim();
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/")) {
      urls.push(trimmed);
    }
  };
  if (Array.isArray(value)) value.forEach(push);
  else push(value);
  return urls;
}

export function readAnswer(
  data: Record<string, unknown>,
  byCode: Record<string, unknown> | undefined,
  key: string,
) {
  if (Object.prototype.hasOwnProperty.call(data, key)) return data[key];
  if (byCode && Object.prototype.hasOwnProperty.call(byCode, key)) return byCode[key];
  return undefined;
}

function textValue(value: unknown) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function emptyApplicant(): MappedApplicant {
  return {
    name: null,
    email: null,
    phone: null,
    school: null,
    gradDate: null,
    city: null,
    state: null,
    usBased: null,
    usBasedProvided: "absent",
    githubUrl: null,
    linkedinUrl: null,
    portfolioUrl: null,
    positionSlug: null,
    stageKey: null,
    note: null,
    handScore: null,
    handScoreError: null,
    yearOrGrad: null,
    major: null,
    basedIn: null,
    keySkills: null,
    notableWork: null,
    resumeAttached: null,
    whyThisScore: null,
    appliedDate: null,
    appliedDateError: null,
    emails: [],
    url1: null,
    url2: null,
    url3: null,
    emailText: null,
    locationFromBasedIn: false,
    answers: {},
    resumeUrls: [],
  };
}

export function applyFieldValue(target: MappedApplicant, field: string, value: unknown) {
  if (value === undefined) return;
  if (field === "resume") {
    target.resumeUrls.push(...resumeUrlsFrom(value));
    target.answers.resume = value;
    return;
  }
  if (field === "us_based") {
    const raw = typeof value === "string" ? value.trim() : textValue(value) ?? "";
    target.answers.us_based = value;
    if (!raw) {
      target.usBased = null;
      target.usBasedProvided = "blank";
      return;
    }
    const normalized = raw.toLowerCase();
    target.usBasedProvided = "explicit";
    target.usBased = normalized === "unknown" ? null : parseUsBased(raw);
    return;
  }
  if (field === "city_state") {
    const text = textValue(value);
    if (text) {
      const split = splitCityState(text);
      target.city = split.city;
      target.state = split.state;
    }
    target.answers.city_state = value;
    return;
  }
  if (field === "links") {
    const text = textValue(value);
    if (text) {
      const kind = classifyLink(text);
      target[kind] = text;
    }
    target.answers.links = value;
    return;
  }

  const text = textValue(value);
  switch (field) {
    case "name":
      target.name = text;
      break;
    case "email":
      if (text) target.email = text.toLowerCase();
      break;
    case "phone":
      target.phone = text;
      break;
    case "hand_score": {
      const parsed = parseHandScore(typeof value === "string" ? value : text ?? "");
      target.handScore = parsed.handScore;
      target.handScoreError = parsed.error;
      return;
    }
    case "year_or_grad":
      target.yearOrGrad = text;
      break;
    case "major":
      target.major = text;
      break;
    case "based_in":
      target.basedIn = text;
      break;
    case "key_skills":
      target.keySkills = text;
      break;
    case "notable_work":
      target.notableWork = text;
      break;
    case "resume_attached":
      target.resumeAttached = typeof value === "string" && value.trim() ? value.trim() : text;
      break;
    case "why_this_score":
      target.whyThisScore = text;
      break;
    case "applied_date": {
      const parsed = parseAppliedDate(typeof value === "string" ? value : text ?? "");
      target.appliedDate = parsed.appliedDate;
      target.appliedDateError = parsed.error;
      return;
    }
    case "emails": {
      const listed = parseEmailList(typeof value === "string" ? value : text ?? "");
      target.emails = listed;
      if (!target.email && listed[0]) target.email = listed[0];
      return;
    }
    case "url_1":
      target.url1 = text;
      break;
    case "url_2":
      target.url2 = text;
      break;
    case "url_3":
      target.url3 = text;
      break;
    case "email_text":
      target.emailText = typeof value === "string" && value.trim() ? value.replace(/\r\n/g, "\n").trim() : null;
      return;
    case "school":
      target.school = text;
      break;
    case "grad_date":
      target.gradDate = text;
      break;
    case "city":
      target.city = text;
      break;
    case "state":
      target.state = text;
      break;
    case "github_url":
      target.githubUrl = text;
      break;
    case "linkedin_url":
      target.linkedinUrl = text;
      break;
    case "portfolio_url":
      target.portfolioUrl = text;
      break;
    case "position_slug":
      target.positionSlug = text;
      break;
    case "stage":
      target.stageKey = text;
      break;
    case "note":
      target.note = text;
      break;
    default:
      target.answers[field] = value;
  }
  if (
    field !== "position_slug" &&
    field !== "stage" &&
    field !== "note" &&
    !target.answers[field]
  ) {
    target.answers[field] = value;
  }
}

export function splitBasedIn(value: string) {
  const parts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) return { city: parts[0], state: parts.slice(1).join(", ") };
  return { city: value.trim() || null, state: null as string | null };
}

/**
 * Explicit yes/no/unknown always wins, including unknown → null.
 * A blank cell uses the value inferred from based_in. An unclear inference
 * stays null on insert and does not wipe a value already stored.
 */
export function resolveStoredUsBased(
  existing: boolean | null,
  mapped: Pick<MappedApplicant, "usBased" | "usBasedProvided">,
) {
  if (mapped.usBasedProvided === "explicit") return mapped.usBased;
  if (mapped.usBasedProvided === "blank" && mapped.usBased !== null) return mapped.usBased;
  return existing;
}

export function finalizeApplicant(target: MappedApplicant) {
  if (target.usBasedProvided === "blank") {
    target.usBased = inferUsBased(target.basedIn);
  }
  if (!target.city && !target.state && target.basedIn) {
    const split = splitBasedIn(target.basedIn);
    target.city = split.city;
    target.state = split.state;
    target.locationFromBasedIn = true;
  }
  return target;
}

export function mapFieldMap(input: {
  fieldMap: Record<string, string>;
  data: Record<string, unknown>;
  dataByQuestionCode?: Record<string, unknown>;
}) {
  const target = emptyApplicant();
  for (const [questionId, field] of Object.entries(input.fieldMap)) {
    applyFieldValue(
      target,
      field,
      readAnswer(input.data, input.dataByQuestionCode, questionId),
    );
  }
  if (!target.positionSlug) {
    const hidden = readAnswer(input.data, input.dataByQuestionCode, "position_slug");
    const text = textValue(hidden);
    if (text) target.positionSlug = text;
  }
  return finalizeApplicant(target);
}
