export const MERGE_FIELDS = [
  "applicant_name",
  "position_title",
  "track_name",
  "first_name",
  "stage",
  "owner_name",
] as const;

export type MergeField = (typeof MERGE_FIELDS)[number];

export const SAMPLE_MERGE_VALUES: Record<MergeField, string> = {
  applicant_name: "Sample Applicant",
  position_title: "Software Factory Intern",
  track_name: "Software factory",
  first_name: "Sample",
  stage: "New",
  owner_name: "Sample Admin",
};

export const EMAIL_AUDIENCES = ["internal", "applicant"] as const;
export type EmailAudience = (typeof EMAIL_AUDIENCES)[number];

export function parseEmailAudience(value: string | null | undefined): EmailAudience {
  return value === "internal" ? "internal" : "applicant";
}

export function audienceLabel(audience: string | null | undefined) {
  return parseEmailAudience(audience) === "internal" ? "Internal" : "To applicant";
}

export type EmailEvent = "form_submitted" | "stage_entered" | "manual";

export type EmailRuleMatch = {
  active: boolean;
  event: EmailEvent;
  stageId: string | null;
  trackSlug: string | null;
};

export type EmailMatchContext = {
  event: EmailEvent;
  stageId: string | null;
  trackSlug: string | null;
};

export function renderTemplate(template: string, values: Record<string, string | null | undefined>) {
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(values, key)) return match;
    const value = values[key];
    return value == null || value === "" ? match : value;
  });
}

export function firstNameFrom(fullName: string) {
  const first = fullName.trim().split(/\s+/)[0];
  return first || fullName.trim();
}

export function ruleMatches(rule: EmailRuleMatch, context: EmailMatchContext) {
  if (!rule.active) return false;
  if (rule.event !== context.event) return false;
  if (rule.event === "stage_entered" && rule.stageId !== context.stageId) return false;
  if (rule.trackSlug && rule.trackSlug !== context.trackSlug) return false;
  return true;
}

export function emailDeliveryPlan(
  provider: string | undefined,
  env: { resendKey?: string | null; from?: string | null } = {},
): {
  status: "skipped_no_provider" | "failed" | "ready";
  error: string;
} {
  if (!provider) {
    return {
      status: "skipped_no_provider",
      error: "Email sending is off until EMAIL_PROVIDER is configured.",
    };
  }
  if (provider === "resend") {
    if (!env.resendKey?.trim() || !env.from?.trim()) {
      return {
        status: "skipped_no_provider",
        error: "Email sending is off until EMAIL_PROVIDER, RESEND_API_KEY, and EMAIL_FROM are configured.",
      };
    }
    return { status: "ready", error: "" };
  }
  return {
    status: "failed",
    error: `Email provider "${provider}" is not implemented. Sending stays off.`,
  };
}
