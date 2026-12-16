import type { FactorDef, RubricDraft } from "@/lib/rubric";
import { documentContext, type AiFactorSuggestion, type AiScoreSuggestion, type ScoreSubject } from "@/lib/rubric-score";

const DOCUMENT_CHARS = 4_000;
const ANSWER_CHARS = 2_000;

/**
 * One short prompt for a single factor. The model judges the uploaded documents.
 * A bad level id is dropped. It never changes a stage.
 */

export function factorJudgmentPrompt(factor: FactorDef, subject: ScoreSubject): string {
  const lines = [
    "Score this one factor from the uploaded documents.",
    "Form answers are extra context when they are present.",
    "Use the lowest level the evidence supports.",
    "If it is not stated, use the lowest level.",
    "Never guess.",
    "Quote one short line.",
    "Return JSON only.",
    jsonShape(factor),
    factorBlock(factor),
    "Uploaded documents:",
    subject.resumeText.trim().slice(0, DOCUMENT_CHARS) || "(no uploaded document text)",
    "Form answers:",
    JSON.stringify(subject.answers ?? {}).slice(0, ANSWER_CHARS),
  ];
  return lines.join("\n");
}

export function parseFactorSuggestion(text: string, factor: FactorDef): AiFactorSuggestion | null {
  const parsed = extractJson(text);
  const record = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  if (Array.isArray(record.factors)) {
    for (const raw of record.factors) {
      const suggestion = normalizeFactor(raw, [factor]);
      if (suggestion) return suggestion;
    }
    return null;
  }
  return normalizeFactor({ ...record, key: factor.key }, [factor]);
}

function jsonShape(factor: FactorDef): string {
  if (factor.style === "count") return '{"count":0,"reason":"short","evidence":"quoted line"}';
  if (factor.style === "sum_parts") {
    const parts = (factor.parts ?? []).map((part) => `"${part.id}":"level_id"`).join(",");
    return `{"parts":{${parts}},"reason":"short","evidence":"quoted line"}`;
  }
  return '{"levelId":"level_id","reason":"short","evidence":"quoted line"}';
}

export function rubricJudgmentPrompt(rubric: Pick<RubricDraft, "factors" | "rules">, subject: ScoreSubject): string {
  const lines = [
    "Suggest a level for every factor.",
    "Judge only the uploaded documents. Form answers are extra context when present.",
    "Do not look up a separate applicant field, and do not invent a place to find the answer.",
    "Use the lowest level the evidence supports.",
    "If it is not stated, use the not-stated or lowest level.",
    "Never guess.",
    "Quote one short line of evidence for each factor.",
    "Return JSON only, with this shape:",
    '{"factors":[{"key":"factor_key","levelId":"level_id","reason":"short reason","evidence":"quoted line"}],"flags":["flag_id"]}',
    "For a count factor, send count instead of levelId.",
    "For a sum_parts factor, send parts as an object of part id to level id.",
    "flags lists only the flag ids the documents support.",
    "",
    "Factors:",
  ];
  for (const factor of rubric.factors) {
    lines.push(factorBlock(factor));
  }
  lines.push("Flags:");
  for (const flag of rubric.rules.flags) lines.push(`- ${flag.id}: ${flag.label}`);
  lines.push("Cutoffs, labels only:");
  for (const cutoff of rubric.rules.cutoffs) lines.push(`- ${cutoff.id}: ${cutoff.label}`);
  lines.push(documentContext(subject));
  return lines.join("\n");
}

export function parseAiSuggestion(text: string, rubric: Pick<RubricDraft, "factors" | "rules">): AiScoreSuggestion {
  const parsed = extractJson(text);
  const record = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  const rawFactors = Array.isArray(record.factors) ? record.factors : [];
  const factors: AiFactorSuggestion[] = [];
  for (const raw of rawFactors) {
    const suggestion = normalizeFactor(raw, rubric.factors);
    if (suggestion) factors.push(suggestion);
  }
  const known = new Set(rubric.rules.flags.map((flag) => flag.id));
  const flagIds = (Array.isArray(record.flags) ? record.flags : [])
    .filter((id): id is string => typeof id === "string" && known.has(id));
  return { factors, flagIds: [...new Set(flagIds)] };
}

function factorBlock(factor: FactorDef): string {
  const lines = [`${factor.key} (${factor.style}, max ${factor.maxPoints}): ${factor.name}. ${factor.why}`];
  for (const level of factor.levels ?? []) lines.push(`- ${level.id}: ${level.points}. ${level.label}. ${level.earns}`);
  for (const area of factor.areas ?? []) lines.push(`- area ${area.id}: ${area.label}. ${area.detail}`);
  if (factor.countPoints?.length) {
    lines.push(`counts: ${factor.countPoints.map((row) => `${row.count}=${row.points}`).join(", ")}`);
  }
  for (const part of factor.parts ?? []) {
    lines.push(`part ${part.id} ${part.name}:`);
    for (const level of part.levels) lines.push(`- ${level.id}: ${level.points}. ${level.label}. ${level.earns}`);
  }
  return lines.join("\n");
}

function normalizeFactor(raw: unknown, factors: FactorDef[]): AiFactorSuggestion | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.key !== "string") return null;
  const factor = factors.find((item) => item.key === record.key);
  if (!factor) return null;
  const reason = clip(record.reason);
  const evidence = clip(record.evidence);
  if (factor.style === "count") {
    const count = typeof record.count === "number" ? record.count : Number(record.count);
    if (!Number.isInteger(count) || !(factor.countPoints ?? []).some((row) => row.count === count)) return null;
    return { key: factor.key, count, reason, evidence };
  }
  if (factor.style === "sum_parts") {
    const parts = record.parts;
    if (!parts || typeof parts !== "object" || Array.isArray(parts)) return null;
    const chosen: Record<string, string> = {};
    for (const part of factor.parts ?? []) {
      const levelId = (parts as Record<string, unknown>)[part.id];
      if (typeof levelId !== "string" || !part.levels.some((level) => level.id === levelId)) return null;
      chosen[part.id] = levelId;
    }
    if (!Object.keys(chosen).length) return null;
    return { key: factor.key, parts: chosen, reason, evidence };
  }
  if (typeof record.levelId !== "string") return null;
  if (!(factor.levels ?? []).some((level) => level.id === record.levelId)) return null;
  return { key: factor.key, levelId: record.levelId, reason, evidence };
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced?.[1] ?? text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The model did not return JSON.");
  return JSON.parse(raw.slice(start, end + 1)) as unknown;
}

function clip(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 400) : "";
}
