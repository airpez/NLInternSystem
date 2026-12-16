import type { FactorDef, FactorStyle, LevelDef, RubricDraft } from "@/lib/rubric";
import { documentContext, type AiFactorSuggestion, type AiScoreSuggestion, type ScoreSubject } from "@/lib/rubric-score";

const DOCUMENT_CHARS = 4_000;
const ANSWER_CHARS = 2_000;

/**
 * One short prompt for a single factor. The model judges the uploaded documents.
 * A bad level id is dropped. It never changes a stage.
 */

export function defaultFactorInstruction(factor: FactorDef): string {
  return [
    "Score this one factor from the uploaded documents.",
    "Form answers are extra context when they are present.",
    ...styleInstructions(factor),
    "Never guess.",
    "Quote one short line.",
  ].join("\n");
}

export function factorJudgmentPrompt(factor: FactorDef, subject: ScoreSubject): string {
  const instruction = factor.aiPrompt?.trim() || defaultFactorInstruction(factor);
  const lines = [
    instruction,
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

export function unusableFactorMessage(factor: FactorDef, reply?: string): string {
  const counts = (factor.countPoints ?? []).map((row) => row.count);
  const base =
    factor.style === "count"
      ? `Needs a count of areas (${counts.join(", ")}), not a level id and not the point value.`
      : factor.style === "sum_parts"
        ? "Needs one level id for each part."
        : "The model did not return a usable level.";
  const snippet = reply?.trim().slice(0, 180);
  return snippet ? `${base} Reply: ${snippet}` : base;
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

/** Level to use when the documents do not address the factor. */
export function notStatedLevelId(levels: LevelDef[] | undefined, style?: FactorStyle): string | null {
  const list = levels ?? [];
  if (!list.length) return null;
  const stated = list.find((level) => /not stated|\bunknown\b/i.test(`${level.label} ${level.earns}`));
  if (stated) return stated.id;
  if (style === "deduction" || style === "bonus") {
    return list.find((level) => level.points === 0)?.id ?? null;
  }
  const nonNegative = list.filter((level) => level.points >= 0);
  if (!nonNegative.length) return null;
  return nonNegative.reduce((best, level) => (level.points < best.points ? level : best)).id;
}

function styleInstructions(factor: FactorDef): string[] {
  if (factor.style === "count") {
    const counts = (factor.countPoints ?? []).map((row) => row.count);
    const lines = [
      "This factor is a count of areas, not a level.",
      `Return how many of the listed areas the documents show. count must be one of ${counts.join(", ")}.`,
      "count is the number of areas. Do not return a level id, and do not return the point value.",
      "Do not round up.",
    ];
    if (counts.includes(0)) lines.push("If none of the areas are addressed, count is 0.");
    return lines;
  }
  if (factor.style === "sum_parts") {
    const lines = [
      "This factor has parts. For each part, pick the level whose description best matches the evidence.",
      "Do not round up.",
      "Never apply a negative level unless you quote a line that supports it.",
    ];
    for (const part of factor.parts ?? []) {
      const id = notStatedLevelId(part.levels);
      const level = part.levels.find((item) => item.id === id);
      lines.push(
        id
          ? `If ${part.name} (${part.id}) is not addressed, use level id ${id}${level ? ` (${level.label})` : ""}.`
          : `If ${part.name} (${part.id}) is not addressed, use its lowest non-negative level.`,
      );
    }
    return lines;
  }
  const id = notStatedLevelId(factor.levels, factor.style);
  const level = (factor.levels ?? []).find((item) => item.id === id);
  return [
    "Pick the level whose description best matches the evidence. Do not round up.",
    "Never apply a negative level unless you quote a line that supports it.",
    id
      ? `If this factor is not addressed, use level id ${id}${level ? ` (${level.label})` : ""}.`
      : "If this factor is not addressed, use the lowest non-negative level.",
    "Return that level's id.",
  ];
}

function jsonShape(factor: FactorDef): string {
  if (factor.style === "count") {
    const example = (factor.countPoints ?? []).find((row) => row.count > 0)?.count ?? 0;
    return `{"count":${example},"reason":"short","evidence":"quoted line"}`;
  }
  if (factor.style === "sum_parts") {
    const parts = (factor.parts ?? []).map((part) => `"${part.id}":"${part.levels[0]?.id ?? "level_id"}"`).join(",");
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
    lines.push(
      `Points for a count of areas: ${factor.countPoints.map((row) => `${row.count} areas = ${row.points} points`).join(", ")}.`,
    );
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
    const count = readCount(factor, record);
    if (count == null) return null;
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

function readCount(factor: FactorDef, record: Record<string, unknown>): number | null {
  const rows = factor.countPoints ?? [];
  const allowed = new Set(rows.map((row) => row.count));
  const explicit = firstInteger(record.count);
  if (explicit != null && allowed.has(explicit)) return explicit;
  const asLevel = firstInteger(record.levelId);
  if (asLevel != null && allowed.has(asLevel)) return asLevel;
  const fromAreas = countFromAreaList(factor, record.areas ?? record.areaIds ?? record.matched);
  if (fromAreas != null && allowed.has(fromAreas)) return fromAreas;
  const numeric = explicit ?? asLevel;
  const pointMatch = rows.filter((row) => row.points === numeric);
  if (numeric != null && pointMatch.length === 1 && !allowed.has(numeric)) return pointMatch[0].count;
  return null;
}

function countFromAreaList(factor: FactorDef, value: unknown): number | null {
  if (!Array.isArray(value) || !value.length) return null;
  const known = new Set((factor.areas ?? []).map((area) => area.id));
  const ids = value.filter((item): item is string => typeof item === "string" && known.has(item));
  if (ids.length) return ids.length;
  return value.length;
}

function firstInteger(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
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
