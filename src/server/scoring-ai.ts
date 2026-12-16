import "server-only";

import { grokReasoningEffort } from "@/lib/ai-settings";
import type { FactorDef, RubricDraft } from "@/lib/rubric";
import { factorJudgmentPrompt, parseFactorSuggestion, unusableFactorMessage } from "@/lib/rubric-ai";
import type { AiFactorSuggestion, AiScoreSuggestion, ScoreSubject } from "@/lib/rubric-score";
import { AiRequestError, loadAiRuntime, sendChatPrompt } from "@/server/ai-client";

const FACTOR_TIMEOUT_MS = 60_000;
const OVERALL_TIMEOUT_MS = 75_000;
const MAX_TOKENS = 400;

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
 * One request per factor, all in flight together. Each call has 60s.
 * The whole button stops at 75s. A failed factor is recorded on its own.
 * The caller still saves a score a person can fill in by hand.
 */
export async function suggestWithAi(
  rubric: Pick<RubricDraft, "factors" | "rules">,
  subject: ScoreSubject,
): Promise<{ suggestion: AiScoreSuggestion; error: string | null; elapsedMs: number }> {
  const runtime = await loadAiRuntime();
  const started = Date.now();
  const batch = new AbortController();
  const timer = setTimeout(() => batch.abort(), OVERALL_TIMEOUT_MS);
  try {
    const settled = await Promise.allSettled(
      rubric.factors.map((factor) => suggestFactor(factor, subject, runtime.provider, runtime.model, batch.signal)),
    );
    const factors: AiFactorSuggestion[] = [];
    const errors: { key: string; message: string }[] = [];
    settled.forEach((result, index) => {
      const factor = rubric.factors[index];
      if (!factor) return;
      if (result.status === "rejected") {
        errors.push({ key: factor.key, message: "The AI request failed." });
        return;
      }
      if (result.value.suggestion) factors.push(result.value.suggestion);
      else errors.push({ key: factor.key, message: result.value.error ?? "The model did not return a usable level." });
    });
    const suggestion: AiScoreSuggestion = { factors, flagIds: [], errors };
    const error = factors.length ? null : errors[0] ? `${factorName(rubric, errors[0].key)}: ${errors[0].message}` : null;
    return { suggestion, error, elapsedMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

async function suggestFactor(
  factor: FactorDef,
  subject: ScoreSubject,
  provider: Awaited<ReturnType<typeof loadAiRuntime>>["provider"],
  model: string,
  batch: AbortSignal,
): Promise<{ suggestion: AiFactorSuggestion | null; error: string | null }> {
  const prompt = factorJudgmentPrompt(factor, subject);
  let lastError = unusableFactorMessage(factor);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (batch.aborted) return { suggestion: null, error: "Stopped after 75s." };
    const ask = attempt === 0 ? prompt : `${prompt}\n\nThe last reply was not usable JSON. Return only the JSON object.`;
    try {
      const result = await sendChatPrompt(ask, undefined, {
        maxChars: 2000,
        json: true,
        timeoutMs: FACTOR_TIMEOUT_MS,
        signal: batch,
        maxTokens: MAX_TOKENS,
        temperature: 0,
        reasoningEffort: grokReasoningEffort(provider, model),
      });
      try {
        const suggestion = parseFactorSuggestion(result.text, factor);
        if (suggestion) return { suggestion, error: null };
        lastError = unusableFactorMessage(factor, result.text);
      } catch {
        lastError = unusableFactorMessage(factor, result.text);
      }
    } catch (error) {
      const message = error instanceof AiRequestError ? error.message : "The AI request failed.";
      return { suggestion: null, error: message };
    }
  }
  return { suggestion: null, error: lastError };
}

function factorName(rubric: Pick<RubricDraft, "factors">, key: string) {
  return rubric.factors.find((factor) => factor.key === key)?.name ?? key;
}
