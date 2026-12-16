import "server-only";

import type { RubricDraft } from "@/lib/rubric";
import { parseAiSuggestion, rubricJudgmentPrompt } from "@/lib/rubric-ai";
import type { AiScoreSuggestion, ScoreSubject } from "@/lib/rubric-score";
import { AiRequestError, loadAiRuntime, sendChatPrompt } from "@/server/ai-client";

const SCORE_TIMEOUT_MS = 20_000;

export async function scoringAiStatus(): Promise<{ available: boolean; reason: string }> {
  try {
    const runtime = await loadAiRuntime();
    if (!runtime.endpointUrl || !runtime.model) {
      return { available: false, reason: "No AI provider is configured. Choose an endpoint and a model in Settings." };
    }
    if (runtime.keyStatus === "missing") {
      return {
        available: false,
        reason: "No AI provider is configured. The API key is missing, so nothing suggests a level.",
      };
    }
    return {
      available: true,
      reason: `Suggestions use ${runtime.model}. A person accepts or edits them. Nothing changes the stage or sends email.`,
    };
  } catch {
    return { available: false, reason: "No AI provider is configured, so nothing suggests a level." };
  }
}

/**
 * One JSON call covers every factor. A timeout or a bad reply is returned as an error.
 * The caller still saves a score a person can fill in by hand.
 */
export async function suggestWithAi(
  rubric: Pick<RubricDraft, "factors" | "rules">,
  subject: ScoreSubject,
): Promise<{ suggestion: AiScoreSuggestion | null; error: string | null; elapsedMs: number }> {
  const prompt = rubricJudgmentPrompt(rubric, subject);
  let elapsedMs = 0;
  let lastError = "The model did not return usable levels.";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const result = await sendChatPrompt(attempt === 0 ? prompt : `${prompt}\n\nThe last reply was not usable JSON. Return only the JSON object.`, undefined, {
        maxChars: 12000,
        json: true,
        timeoutMs: SCORE_TIMEOUT_MS,
      });
      elapsedMs += result.elapsedMs;
      try {
        const suggestion = parseAiSuggestion(result.text, rubric);
        if (suggestion.factors.length) return { suggestion, error: null, elapsedMs };
        lastError = "The model did not return usable levels.";
      } catch {
        lastError = "The model did not return JSON.";
      }
    } catch (error) {
      const message = error instanceof AiRequestError ? error.message : "The AI request failed.";
      return { suggestion: null, error: message, elapsedMs };
    }
  }
  return { suggestion: null, error: lastError, elapsedMs };
}
