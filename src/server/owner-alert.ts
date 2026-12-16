import { eq } from "drizzle-orm";

import { getDb, getSql } from "@/db";
import { applicants, applications, emailTemplates, positions, rubrics } from "@/db/schema";
import { scrubSecret } from "@/lib/ai-settings";
import { firstNameFrom, renderTemplate } from "@/lib/email";
import { locationFlag } from "@/lib/utils";
import { displayScore, readSnapshot, type FactorScore } from "@/lib/rubric-score";
import type { RubricRules } from "@/lib/rubric";
import { highScoreThreshold } from "@/lib/dashboard";
import { sendEmail } from "@/server/email";

export const OWNER_ALERT_KEY = "owner_new_applicant_alert";

export const OWNER_ALERT_SUBJECT = "{{applicant_name}} scored {{score}} for {{position_title}}";

export const OWNER_ALERT_BODY = `{{applicant_name}} applied for {{position_title}}.
Score: {{score}}
{{badge}}
{{reason}}

{{application_url}}`;

const EMPTY_RULES: RubricRules = {
  cutoffs: [],
  flags: [],
  tiers: [{ label: "Pass", min: 0 }],
  notEligibleTier: "Not eligible",
  notEligibleCutoffs: [],
  tieBreak: [],
  switches: [],
};

export async function maybeAlertOwner(applicationId: string) {
  try {
    await sendOwnerAlert(applicationId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(`Owner alert failed for ${applicationId}: ${scrubSecret(message)}`);
  }
}

async function sendOwnerAlert(applicationId: string) {
  const columns = await getSql()<{ column_name: string }[]>`
    select column_name from information_schema.columns
    where table_schema = 'public'
      and table_name = 'positions'
      and column_name in ('owner_admin_id', 'notify_threshold')
  `;
  const names = new Set(columns.map((row) => row.column_name));
  if (!names.has("owner_admin_id") || !names.has("notify_threshold")) return;

  const alertRows = await getSql()<{ owner_admin_id: string | null; notify_threshold: number | null; email: string | null }[]>`
    select position.owner_admin_id, position.notify_threshold, admin.email
    from public.applications as application
    join public.positions as position on position.id = application.position_id
    left join public.admins as admin on admin.id = position.owner_admin_id
    where application.id = ${applicationId}
    limit 1
  `;
  const alert = alertRows[0];
  if (!alert?.owner_admin_id || !alert.email || alert.notify_threshold == null) return;
  const storedThreshold = Number(alert.notify_threshold);
  if (!Number.isInteger(storedThreshold)) return;
  const threshold = highScoreThreshold(storedThreshold);
  if (storedThreshold !== threshold) return;

  const already = await getSql()<{ id: string }[]>`
    select id from public.email_logs
    where application_id = ${applicationId} and template_key = ${OWNER_ALERT_KEY}
    limit 1
  `;
  if (already.length > 0) return;

  const db = getDb();
  const [row] = await db
    .select({
      name: applicants.name,
      usBased: applicants.usBased,
      positionTitle: positions.title,
      scoreBreakdown: applications.scoreBreakdown,
    })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!row) return;
  const snapshot = readSnapshot(row.scoreBreakdown);
  if (!snapshot) return;
  const [rubric] = snapshot.rubricId
    ? await db.select({ rules: rubrics.rules }).from(rubrics).where(eq(rubrics.id, snapshot.rubricId)).limit(1)
    : [];
  const shown = displayScore(snapshot.factors, rubric?.rules ?? EMPTY_RULES);
  if (shown.total < threshold) return;
  const flag = locationFlag(row.usBased);
  const reason = topReason(snapshot.factors);
  const [template] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, OWNER_ALERT_KEY)).limit(1);
  const values = {
    applicant_name: row.name,
    first_name: firstNameFrom(row.name),
    position_title: row.positionTitle,
    score: String(shown.total),
    badge: flag?.label ?? "",
    reason,
    application_url: applicationUrl(applicationId),
  };
  await sendEmail({
    to: alert.email,
    templateKey: OWNER_ALERT_KEY,
    subject: renderTemplate(template?.subject || OWNER_ALERT_SUBJECT, values),
    body: renderTemplate(template?.body || OWNER_ALERT_BODY, values),
    applicationId,
    adminId: null,
  });
}

function topReason(factors: FactorScore[]) {
  const best = [...factors].sort((a, b) => (b.applied?.points ?? 0) - (a.applied?.points ?? 0))[0];
  if (!best?.applied || best.applied.points <= 0) return "";
  return `${best.name}: ${best.applied.reason || best.applied.evidence || best.applied.label}`;
}

function applicationUrl(applicationId: string) {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  return `${base}/applications/${applicationId}`;
}
