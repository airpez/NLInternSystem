import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  activities,
  admins,
  applicants,
  applications,
  emailLogs,
  emailRules,
  emailTemplates,
  positions,
  stages,
  tracks,
} from "@/db/schema";
import {
  emailDeliveryPlan,
  firstNameFrom,
  renderTemplate,
  ruleMatches,
  type EmailEvent,
} from "@/lib/email";
import { scrubSecret } from "@/lib/ai-settings";
import { trackLabel } from "@/lib/tracks";

export async function sendEmail(input: {
  to: string;
  templateKey: string;
  subject: string;
  body: string;
  applicationId?: string | null;
  adminId?: string | null;
}) {
  const apiKey = process.env.RESEND_API_KEY ?? "";
  const from = process.env.EMAIL_FROM ?? "";
  const plan = emailDeliveryPlan(process.env.EMAIL_PROVIDER, { resendKey: apiKey, from });
  if (plan.status !== "ready") {
    const [log] = await getDb()
      .insert(emailLogs)
      .values({
        applicationId: input.applicationId ?? null,
        adminId: input.adminId ?? null,
        templateKey: input.templateKey,
        toAddress: input.to,
        status: plan.status,
        error: plan.error,
        sentAt: null,
      })
      .returning({ id: emailLogs.id, status: emailLogs.status });
    return { status: plan.status, logId: log.id, error: plan.error };
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: input.to, subject: input.subject, text: input.body }),
    });
    if (!response.ok) {
      const raw = await response.text();
      throw new Error(scrubSecret(`HTTP ${response.status}. ${raw}`, [apiKey]));
    }
    const [log] = await getDb()
      .insert(emailLogs)
      .values({
        applicationId: input.applicationId ?? null,
        adminId: input.adminId ?? null,
        templateKey: input.templateKey,
        toAddress: input.to,
        status: "sent",
        error: null,
        sentAt: new Date(),
      })
      .returning({ id: emailLogs.id });
    return { status: "sent" as const, logId: log.id, error: "" };
  } catch (error) {
    const message = scrubSecret(error instanceof Error ? error.message : "The email could not be sent.", [apiKey]);
    const [log] = await getDb()
      .insert(emailLogs)
      .values({
        applicationId: input.applicationId ?? null,
        adminId: input.adminId ?? null,
        templateKey: input.templateKey,
        toAddress: input.to,
        status: "failed",
        error: message,
        sentAt: null,
      })
      .returning({ id: emailLogs.id });
    return { status: "failed" as const, logId: log.id, error: message };
  }
}

export async function fireEmailEvent(
  event: EmailEvent,
  applicationId: string,
  adminId?: string | null,
) {
  const db = getDb();
  const [context] = await db
    .select({
      applicantName: applicants.name,
      applicantEmail: applicants.email,
      positionTitle: positions.title,
      trackSlug: positions.track,
      trackName: tracks.name,
      stageId: applications.stageId,
      stageLabel: stages.label,
      ownerName: admins.name,
    })
    .from(applications)
    .innerJoin(applicants, eq(applications.applicantId, applicants.id))
    .innerJoin(positions, eq(applications.positionId, positions.id))
    .innerJoin(stages, eq(applications.stageId, stages.id))
    .leftJoin(tracks, eq(positions.track, tracks.slug))
    .leftJoin(admins, eq(applications.ownerAdminId, admins.id))
    .where(eq(applications.id, applicationId))
    .limit(1);
  if (!context) return;

  const rules = await db
    .select({
      id: emailRules.id,
      event: emailRules.event,
      stageId: emailRules.stageId,
      trackSlug: emailRules.trackSlug,
      active: emailRules.active,
      templateKey: emailTemplates.key,
      templateActive: emailTemplates.active,
      subject: emailTemplates.subject,
      body: emailTemplates.body,
    })
    .from(emailRules)
    .innerJoin(emailTemplates, eq(emailRules.templateId, emailTemplates.id))
    .where(eq(emailRules.event, event));

  const values = {
    applicant_name: context.applicantName,
    position_title: context.positionTitle,
    track_name: trackLabel(context.trackSlug, context.trackName),
    first_name: firstNameFrom(context.applicantName),
    stage: context.stageLabel,
    owner_name: context.ownerName ?? "",
  };

  for (const rule of rules) {
    if (!rule.templateActive) continue;
    const matches = ruleMatches(
      {
        active: rule.active,
        event: rule.event as EmailEvent,
        stageId: rule.stageId,
        trackSlug: rule.trackSlug,
      },
      { event, stageId: context.stageId, trackSlug: context.trackSlug },
    );
    if (!matches) continue;

    if (!context.applicantEmail) {
      await db.insert(activities).values({
        applicationId,
        adminId: adminId ?? null,
        actor: adminId ? "admin" : "system",
        type: "email_skipped",
        body: "Email was not sent. This applicant has no email address.",
        metadata: { templateKey: rule.templateKey, status: "skipped_no_email", ruleId: rule.id },
      });
      continue;
    }

    const subject = renderTemplate(rule.subject, values);
    const body = renderTemplate(rule.body, values);
    const result = await sendEmail({
      to: context.applicantEmail,
      templateKey: rule.templateKey,
      subject,
      body,
      applicationId,
      adminId: adminId ?? null,
    });
    const skipped = result.status !== "sent";
    await db.insert(activities).values({
      applicationId,
      adminId: adminId ?? null,
      actor: adminId ? "admin" : "system",
      type: skipped ? "email_skipped" : "email_sent",
      body: skipped
        ? `Email "${subject}" was not sent to ${context.applicantEmail}. ${result.error}`
        : `Email "${subject}" was sent to ${context.applicantEmail}.`,
      metadata: { templateKey: rule.templateKey, status: result.status, ruleId: rule.id },
    });
  }
}

export async function safeFireEmailEvent(
  event: EmailEvent,
  applicationId: string,
  adminId?: string | null,
) {
  try {
    await fireEmailEvent(event, applicationId, adminId);
  } catch (error) {
    console.error(`Email event ${event} failed for ${applicationId}`, error);
  }
}
