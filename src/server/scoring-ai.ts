import "server-only";

/**
 * Judgment factors can take a model suggestion only when this app already has an AI client.
 * It does not. No environment variable turns suggestions on, and this module does not call a provider.
 */
export function scoringAiStatus(): { available: false; reason: string } {
  return {
    available: false,
    reason: "No AI provider is configured in this app. A person scores these factors. Nothing in the environment turns suggestions on.",
  };
}
