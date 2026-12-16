import { maybeAlertOwner } from "@/server/owner-alert";

/** Runs after a system score is saved. */
export async function afterApplicationScored(applicationId: string) {
  if (!applicationId) return;
  await maybeAlertOwner(applicationId);
}
