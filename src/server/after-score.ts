/** Runs after a system score is saved. Owner alerts plug in here without changing intake. */
export async function afterApplicationScored(applicationId: string) {
  if (!applicationId) return;
}
