import { emailLogs } from "@/db/schema";
import { getDb } from "@/db";

export type EmailStatus = "skipped" | "sent" | "failed";

export function emailDeliveryPlan(provider: string | undefined): {
  status: Exclude<EmailStatus, "sent">;
  error: string;
} {
  if (!provider) {
    return {
      status: "skipped",
      error: "Email sending is off until EMAIL_PROVIDER is configured.",
    };
  }
  return {
    status: "failed",
    error: `Email provider "${provider}" is not implemented. Sending stays off.`,
  };
}

/**
 * Provider adapter. With EMAIL_PROVIDER unset this writes an EmailLog row and sends nothing.
 * Decision mail is never called automatically.
 */
export async function sendEmail(input: {
  to: string;
  templateKey: string;
  subject: string;
  body: string;
  applicationId?: string | null;
  adminId?: string | null;
}) {
  const plan = emailDeliveryPlan(process.env.EMAIL_PROVIDER);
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
    .returning({ id: emailLogs.id });

  return { status: plan.status, logId: log.id, error: plan.error };
}
