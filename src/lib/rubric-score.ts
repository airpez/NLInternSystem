import type { ApplicantField, FactorDef, LevelDef, LevelMap, RubricDraft, RubricRules } from "@/lib/rubric";

/**
 * Turn a rubric plus an application into labels.
 * The result never includes a stage change, a rejection, or a hide.
 */

export type ScoreSubject = {
  answers: Record<string, unknown>;
  applicant: {
    usBased: boolean | null;
    school: string | null;
    yearOrGrad: string | null;
    major: string | null;
    basedIn: string | null;
    keySkills: string | null;
    notableWork: string | null;
    resumeAttached: string | null;
    whyThisScore: string | null;
    emailText: string | null;
    gradDate: string | null;
    name: string | null;
  };
  resumeText: string;
  hasResumeFile: boolean;
  appliedAt: string | null;
};

export type PartChoice = { id: string; name: string; levelId: string; label: string; points: number };

export type AppliedChoice = {
  points: number;
  label: string;
  levelId?: string;
  count?: number;
  parts?: PartChoice[];
  evidence: string;
  reason?: string;
  /** Level id before the abroad switch lifted the points. The flag still uses this level. */
  adjustedFrom?: string;
};

export type AiFactorSuggestion = {
  key: string;
  levelId?: string;
  count?: number;
  parts?: Record<string, string>;
  reason: string;
  evidence: string;
};

export type AiScoreSuggestion = {
  factors: AiFactorSuggestion[];
  flagIds: string[];
  errors?: { key: string; message: string }[];
};

export type FactorScore = {
  key: string;
  name: string;
  style: FactorDef["style"];
  maxPoints: number;
  why: string;
  auto: AppliedChoice | null;
  ai: AppliedChoice | null;
  reviewer: AppliedChoice | null;
  applied: AppliedChoice | null;
  manual: boolean;
};

export type ReviewerPicks = Record<string, { levelId?: string; count?: number; parts?: Record<string, string> }>;

export type ScoreSnapshot = {
  kind: "rubric";
  rubricId: string;
  version: number;
  title: string;
  complete: boolean;
  rawTotal: number | null;
  total: number | null;
  tier: string | null;
  ranked: boolean;
  bank: string | null;
  flags: { id: string; label: string }[];
  cutoffs: { id: string; label: string; effect: string }[];
  factors: FactorScore[];
  tieBreak: (number | string | null)[];
  manualKeys: string[];
  previous: { total: number | null; tier: string | null } | null;
  aiAvailable: boolean;
  aiError: string | null;
  aiElapsedMs: number | null;
  aiInput: AiScoreSuggestion | null;
};

export function scoreRubric(input: {
  rubric: { id: string; version: number; title: string } & RubricDraft;
  subject: ScoreSubject;
  picks?: ReviewerPicks;
  previous?: { total: number | null; tier: string | null } | null;
  ai?: AiScoreSuggestion | null;
  aiAvailable?: boolean;
  aiError?: string | null;
  aiElapsedMs?: number | null;
}): ScoreSnapshot {
  const picks = input.picks ?? {};
  const suggestions = new Map((input.ai?.factors ?? []).map((factor) => [factor.key, factor]));
  const factors = input.rubric.factors
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((factor) => scoreFactor(factor, input.subject, input.rubric.rules, picks[factor.key], suggestions.get(factor.key)));

  const complete = factors.every((factor) => factor.applied);
  const rawTotal = complete ? factors.reduce((sum, factor) => sum + (factor.applied?.points ?? 0), 0) : null;
  const fired = complete
    ? input.rubric.rules.cutoffs.filter((cutoff) => levelSelected(factors, cutoff.when.factorKey, cutoff.when.levelId))
    : [];
  let total = rawTotal;
  let cap: number | null = null;
  for (const cutoff of fired) {
    if (cutoff.effect.type === "cap_total") cap = cap == null ? cutoff.effect.cap : Math.min(cap, cutoff.effect.cap);
  }
  if (total != null && cap != null) total = Math.min(total, cap);

  const bankCutoff = fired.find((cutoff) => cutoff.effect.type === "move_to_bank");
  const notEligible = fired.some(
    (cutoff) => input.rubric.rules.notEligibleCutoffs.includes(cutoff.id) && cutoff.effect.type === "not_eligible",
  );
  let tier: string | null = null;
  if (complete && total != null) {
    if (notEligible) tier = input.rubric.rules.notEligibleTier;
    else {
      const ordered = input.rubric.rules.tiers.slice().sort((a, b) => b.min - a.min);
      tier = ordered.find((row) => total >= row.min)?.label ?? null;
    }
  }

  const flags = mergeFlags(input.rubric.rules, input.subject, factors, input.ai?.flagIds ?? []);

  const tieBreak = input.rubric.rules.tieBreak.map((item) => {
    if (item.type === "earlier_application") return input.subject.appliedAt;
    return factors.find((factor) => factor.key === item.factorKey)?.applied?.points ?? null;
  });

  return {
    kind: "rubric",
    rubricId: input.rubric.id,
    version: input.rubric.version,
    title: input.rubric.title,
    complete,
    rawTotal,
    total,
    tier,
    ranked: !(bankCutoff && bankCutoff.effect.type === "move_to_bank"),
    bank: bankCutoff && bankCutoff.effect.type === "move_to_bank" ? bankCutoff.effect.bank : null,
    flags,
    cutoffs: fired.map((cutoff) => ({
      id: cutoff.id,
      label: cutoff.label,
      effect: effectLabel(cutoff.effect),
    })),
    factors,
    tieBreak,
    manualKeys: factors.filter((factor) => factor.manual && !factor.applied).map((factor) => factor.key),
    previous: input.previous ?? null,
    aiAvailable: input.aiAvailable === true,
    aiError: input.aiError ?? null,
    aiElapsedMs: input.aiElapsedMs ?? null,
    aiInput: input.ai ?? null,
  };
}

export function picksFromSnapshot(snapshot: ScoreSnapshot | null): ReviewerPicks {
  if (!snapshot) return {};
  const picks: ReviewerPicks = {};
  for (const factor of snapshot.factors) {
    if (!factor.reviewer) continue;
    picks[factor.key] = {
      levelId: factor.reviewer.levelId,
      count: factor.reviewer.count,
      parts: factor.reviewer.parts ? Object.fromEntries(factor.reviewer.parts.map((part) => [part.id, part.levelId])) : undefined,
    };
  }
  return picks;
}

export function readSnapshot(value: unknown): ScoreSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if ((value as { kind?: string }).kind !== "rubric") return null;
  return value as ScoreSnapshot;
}

export function clampDisplayedScore(total: number) {
  return Math.min(100, Math.max(1, total));
}

/** A number for the list and the score card. Missing factors count as 0. `complete` stays unchanged. */
export function displayScore(factors: FactorScore[], rules: RubricRules): {
  total: number;
  tier: string;
  aiSuggested: boolean;
  missing: number;
} {
  const raw = factors.reduce((sum, factor) => sum + (factor.applied?.points ?? 0), 0);
  const fired = rules.cutoffs.filter((cutoff) => levelSelected(factors, cutoff.when.factorKey, cutoff.when.levelId));
  let capped = raw;
  let cap: number | null = null;
  for (const cutoff of fired) {
    if (cutoff.effect.type === "cap_total") cap = cap == null ? cutoff.effect.cap : Math.min(cap, cutoff.effect.cap);
  }
  if (cap != null) capped = Math.min(capped, cap);
  const total = clampDisplayedScore(capped);
  const notEligible = fired.some(
    (cutoff) => rules.notEligibleCutoffs.includes(cutoff.id) && cutoff.effect.type === "not_eligible",
  );
  const tier = notEligible
    ? rules.notEligibleTier
    : (rules.tiers.slice().sort((a, b) => b.min - a.min).find((row) => total >= row.min)?.label ?? "Pass");
  return {
    total,
    tier,
    aiSuggested: factors.some((factor) => factor.ai && !factor.reviewer),
    missing: factors.filter((factor) => !factor.applied).length,
  };
}

export function tierLabel(snapshot: Pick<ScoreSnapshot, "complete" | "tier" | "bank"> | null): string {
  if (!snapshot || !snapshot.complete) return "Needs scoring";
  if (snapshot.bank && snapshot.tier) return `${snapshot.tier} · ${snapshot.bank}`;
  if (snapshot.bank) return snapshot.bank;
  return snapshot.tier ?? "Needs scoring";
}

/** Higher total first. Equal totals use the rubric tie-break: higher factor points, then an earlier application. */
export function compareScoreOrder(
  a: { total: number | null; tieBreak: (number | string | null)[] },
  b: { total: number | null; tieBreak: (number | string | null)[] },
): number {
  if (a.total == null && b.total == null) return compareTie(a.tieBreak, b.tieBreak);
  if (a.total == null) return 1;
  if (b.total == null) return -1;
  if (a.total !== b.total) return b.total - a.total;
  return compareTie(a.tieBreak, b.tieBreak);
}

export function combineDocumentText(resumeText: string | null | undefined, documents: { extractedText: string | null }[] = []): string {
  return [resumeText, ...documents.map((document) => document.extractedText)]
    .map((text) => text?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 20000);
}

export function documentContext(subject: ScoreSubject): string {
  return [
    "Uploaded documents (resume and application text):",
    subject.resumeText.trim().slice(0, 12000) || "(no uploaded document text)",
    "Form answers, extra context only:",
    JSON.stringify(subject.answers ?? {}),
  ].join("\n");
}

export function judgmentPrompt(factor: FactorDef, subject: ScoreSubject): string {
  const lines = [
    "Score one factor from the applicant's uploaded documents.",
    "Form answers are extra context when they are present.",
    "Do not look up a separate applicant field.",
    "Use the lowest level the evidence supports.",
    "If it is not stated, score it as not stated.",
    "Never guess.",
    "Quote the evidence.",
    `Factor: ${factor.name}`,
    factor.why,
  ];
  for (const level of factor.levels ?? []) {
    lines.push(`- ${level.id}: ${level.points} points. ${level.earns}`);
  }
  for (const part of factor.parts ?? []) {
    lines.push(`Part ${part.name}:`);
    for (const level of part.levels) lines.push(`- ${part.id}/${level.id}: ${level.points}. ${level.earns}`);
  }
  if (factor.areas?.length) {
    lines.push("Count which of these areas the evidence shows. Do not infer an area that is not stated.");
    for (const area of factor.areas) lines.push(`- ${area.label}: ${area.detail}`);
  }
  lines.push(documentContext(subject));
  return lines.join("\n");
}

function scoreFactor(
  factor: FactorDef,
  subject: ScoreSubject,
  rules: RubricRules,
  pick?: ReviewerPicks[string],
  suggestion?: AiFactorSuggestion,
): FactorScore {
  if (factor.style === "sum_parts") return scoreSum(factor, subject, pick, suggestion);
  const auto = autoChoice(factor, subject);
  const ai = aiChoice(factor, suggestion);
  const reviewer = reviewerChoice(factor, pick);
  const applied = applySwitch(factor, rules, reviewer ?? ai ?? auto);
  return {
    key: factor.key,
    name: factor.name,
    style: factor.style,
    maxPoints: factor.maxPoints,
    why: factor.why,
    auto,
    ai,
    reviewer,
    applied,
    manual: applied == null,
  };
}

function scoreSum(factor: FactorDef, subject: ScoreSubject, pick?: ReviewerPicks[string], suggestion?: AiFactorSuggestion): FactorScore {
  const autoParts: PartChoice[] = [];
  const aiParts: PartChoice[] = [];
  const reviewerParts: PartChoice[] = [];
  const appliedParts: PartChoice[] = [];
  let autoComplete = true;
  let aiComplete = true;
  let anyReviewer = false;
  for (const part of factor.parts ?? []) {
    const autoLevel = chooseLevel(part.levels, subject, false);
    const aiLevel = part.levels.find((level) => level.id === suggestion?.parts?.[part.id]);
    const picked = part.levels.find((level) => level.id === pick?.parts?.[part.id]);
    if (!autoLevel) autoComplete = false;
    else autoParts.push(partChoice(part, autoLevel.level));
    if (!aiLevel) aiComplete = false;
    else aiParts.push(partChoice(part, aiLevel));
    if (picked) {
      anyReviewer = true;
      reviewerParts.push(partChoice(part, picked));
    }
    const chosen = picked ?? aiLevel ?? autoLevel?.level;
    if (chosen) appliedParts.push(partChoice(part, chosen));
  }
  const expected = factor.parts?.length ?? 0;
  const auto = autoComplete && autoParts.length === expected ? packParts(autoParts, "Mapped from the application.") : null;
  const ai =
    suggestion && aiComplete && aiParts.length === expected
      ? packParts(aiParts, suggestion.evidence || "AI suggestion.", suggestion.reason)
      : null;
  const reviewer = anyReviewer ? packParts(reviewerParts, "Reviewer choice.") : null;
  const applied = appliedParts.length === expected ? packParts(appliedParts, appliedEvidence(reviewer, ai, auto)) : null;
  return {
    key: factor.key,
    name: factor.name,
    style: factor.style,
    maxPoints: factor.maxPoints,
    why: factor.why,
    auto,
    ai,
    reviewer,
    applied,
    manual: applied == null,
  };
}

function partChoice(part: { id: string; name: string }, level: LevelDef): PartChoice {
  return { id: part.id, name: part.name, levelId: level.id, label: level.label, points: level.points };
}

function packParts(parts: PartChoice[], evidence: string, reason?: string): AppliedChoice {
  return {
    points: parts.reduce((sum, part) => sum + part.points, 0),
    label: parts.map((part) => `${part.name}: ${part.label}`).join("; "),
    parts,
    evidence,
    reason,
  };
}

function appliedEvidence(reviewer: AppliedChoice | null, ai: AppliedChoice | null, auto: AppliedChoice | null) {
  return reviewer?.evidence || ai?.evidence || auto?.evidence || "Applied.";
}

function aiChoice(factor: FactorDef, suggestion?: AiFactorSuggestion): AppliedChoice | null {
  if (!suggestion) return null;
  if (factor.style === "count" && typeof suggestion.count === "number") {
    const row = (factor.countPoints ?? []).find((item) => item.count === suggestion.count);
    if (!row) return null;
    return {
      points: row.points,
      label: `${row.count} areas`,
      count: row.count,
      evidence: suggestion.evidence,
      reason: suggestion.reason,
    };
  }
  if (factor.style === "sum_parts" || !suggestion.levelId) return null;
  const level = (factor.levels ?? []).find((item) => item.id === suggestion.levelId);
  if (!level) return null;
  return {
    points: level.points,
    label: level.label,
    levelId: level.id,
    evidence: suggestion.evidence,
    reason: suggestion.reason,
  };
}

function autoChoice(factor: FactorDef, subject: ScoreSubject): AppliedChoice | null {
  if (factor.style === "count") return countChoice(factor, subject);
  if (factor.style === "sum_parts") return null;
  const choice = chooseLevel(factor.levels ?? [], subject, factor.style === "deduction");
  if (!choice) return null;
  return {
    points: choice.level.points,
    label: choice.level.label,
    levelId: choice.level.id,
    evidence: choice.evidence,
  };
}

function reviewerChoice(factor: FactorDef, pick?: ReviewerPicks[string]): AppliedChoice | null {
  if (!pick) return null;
  if (factor.style === "count" && typeof pick.count === "number") {
    const row = (factor.countPoints ?? []).find((item) => item.count === pick.count);
    if (!row) return null;
    return { points: row.points, label: `${row.count} areas`, count: row.count, evidence: "Reviewer choice." };
  }
  if (factor.style === "sum_parts") return null;
  if (!pick.levelId) return null;
  const level = (factor.levels ?? []).find((item) => item.id === pick.levelId);
  if (!level) return null;
  return { points: level.points, label: level.label, levelId: level.id, evidence: "Reviewer choice." };
}

function countChoice(factor: FactorDef, subject: ScoreSubject): AppliedChoice | null {
  const areas = factor.areas ?? [];
  if (!areas.length || areas.some((area) => !area.map)) return null;
  const hits = areas.filter((area) => area.map && mapMatches(subject, area.map));
  const row = (factor.countPoints ?? []).find((item) => item.count === hits.length);
  if (!row) return null;
  return {
    points: row.points,
    label: `${hits.length} of ${areas.length}`,
    count: hits.length,
    evidence: hits.length ? hits.map((area) => area.label).join(", ") : "None of the mapped areas.",
  };
}

function chooseLevel(levels: LevelDef[], subject: ScoreSubject, deduction: boolean): { level: LevelDef; evidence: string } | null {
  if (!levels.some((level) => level.map)) return null;
  const matches = levels.filter((level) => level.map && mapMatches(subject, level.map));
  if (deduction && matches.length) {
    const level = matches.reduce((best, item) => (item.points < best.points ? item : best));
    return { level, evidence: evidenceFor(subject, level.map) };
  }
  const ranked = matches.slice().sort((a, b) => b.points - a.points);
  if (ranked[0]) return { level: ranked[0], evidence: evidenceFor(subject, ranked[0].map) };
  const fallback = levels.find((level) => level.fallback);
  if (!fallback) return null;
  return { level: fallback, evidence: evidenceFor(subject, fallback.map) || "Not stated." };
}

function applySwitch(factor: FactorDef, rules: RubricRules, choice: AppliedChoice | null): AppliedChoice | null {
  const enabled = rules.switches.find((item) => item.enabled && item.factorKey === factor.key && item.id === "score_abroad_same_as_us");
  if (!enabled || !choice) return choice;
  const outside = (factor.levels ?? []).find((level) => level.id === "needs_visa");
  const judged = choice.adjustedFrom ?? choice.levelId;
  if (!outside || judged !== outside.id) return choice;
  const top = (factor.levels ?? []).slice().sort((a, b) => b.points - a.points)[0];
  if (!top || top.id === outside.id) return choice;
  return {
    ...choice,
    points: top.points,
    label: top.label,
    levelId: top.id,
    adjustedFrom: outside.id,
    evidence: "Switch on: scored at the top level, the same as a US applicant. The location flag still stands.",
  };
}

function levelSelected(factors: FactorScore[], factorKey: string, levelId: string) {
  const factor = factors.find((item) => item.key === factorKey);
  if (!factor?.applied) return false;
  if (factor.applied.levelId === levelId || factor.applied.adjustedFrom === levelId) return true;
  return Boolean(factor.applied.parts?.some((part) => part.levelId === levelId));
}

function mergeFlags(rules: RubricRules, subject: ScoreSubject, factors: FactorScore[], suggestedIds: string[]) {
  const seen = new Set<string>();
  const flags: { id: string; label: string }[] = [];
  for (const flag of rules.flags) {
    const suggested = suggestedIds.includes(flag.id);
    if (!suggested && !flagMatches(flag.when, subject, factors)) continue;
    if (seen.has(flag.id)) continue;
    seen.add(flag.id);
    flags.push({ id: flag.id, label: flag.label });
  }
  return flags;
}

function flagMatches(when: RubricRules["flags"][number]["when"], subject: ScoreSubject, factors: FactorScore[]) {
  if (when.type === "applicant_boolean") return subject.applicant.usBased === when.equals;
  if (when.type === "no_resume_file") return !subject.hasResumeFile;
  if (when.type === "factor_level") return levelSelected(factors, when.factorKey, when.levelId);
  const blob = documentBlob(subject);
  return when.terms.some((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(blob));
}

function effectLabel(effect: RubricRules["cutoffs"][number]["effect"]) {
  if (effect.type === "not_eligible") return "Not eligible";
  if (effect.type === "cap_total") return `Cap total at ${effect.cap}`;
  return `Move to ${effect.bank}`;
}

function mapMatches(subject: ScoreSubject, map: LevelMap): boolean {
  if (map.source === "resume_file") return map.op === "absent" ? !subject.hasResumeFile : subject.hasResumeFile;
  if (map.source === "applicant" && map.op === "boolean" && map.key === "us_based") {
    if (map.value === "true") return subject.applicant.usBased === true;
    if (map.value === "false") return subject.applicant.usBased === false;
    return subject.applicant.usBased == null;
  }
  const text = readText(subject, map).trim().toLowerCase();
  if (map.op === "present") return text.length > 0;
  if (map.op === "absent") return text.length === 0;
  if (map.op === "equals") return text === String(map.value ?? "").trim().toLowerCase();
  if (map.op === "contains") return text.includes(String(map.value ?? "").trim().toLowerCase());
  const terms = Array.isArray(map.value) ? map.value : [String(map.value ?? "")];
  return terms.some((term) => term && text.includes(term.toLowerCase()));
}

function readText(subject: ScoreSubject, map: LevelMap): string {
  if (map.source === "resume_file") return subject.hasResumeFile ? "present" : "";
  if (map.source === "form") return asText(subject.answers[map.key]);
  return applicantText(subject, map.key);
}

function applicantText(subject: ScoreSubject, key: ApplicantField): string {
  if (key === "us_based") {
    if (subject.applicant.usBased === true) return "true";
    if (subject.applicant.usBased === false) return "false";
    return "";
  }
  const value = {
    school: subject.applicant.school,
    year_or_grad: subject.applicant.yearOrGrad,
    major: subject.applicant.major,
    based_in: subject.applicant.basedIn,
    key_skills: subject.applicant.keySkills,
    notable_work: subject.applicant.notableWork,
    resume_attached: subject.applicant.resumeAttached,
    why_this_score: subject.applicant.whyThisScore,
    email_text: subject.applicant.emailText,
    grad_date: subject.applicant.gradDate,
    name: subject.applicant.name,
  }[key];
  return value ?? "";
}

function evidenceFor(subject: ScoreSubject, map?: LevelMap): string {
  if (!map) return "Not stated.";
  if (map.source === "resume_file") return subject.hasResumeFile ? "A resume file is attached." : "No resume file.";
  if (map.source === "applicant" && map.key === "us_based") {
    if (subject.applicant.usBased === true) return "US-based: yes";
    if (subject.applicant.usBased === false) return "US-based: no";
    return "US-based: unknown";
  }
  const text = readText(subject, map).trim();
  if (!text) return "Not stated.";
  return `"${text.slice(0, 240)}"`;
}

function documentBlob(subject: ScoreSubject): string {
  const parts = [subject.resumeText];
  for (const value of Object.values(subject.answers)) parts.push(asText(value));
  return parts.join("\n");
}

function asText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((item) => asText(item)).join(" ");
  return "";
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compareTie(a: (number | string | null)[], b: (number | string | null)[]) {
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const left = a[index] ?? null;
    const right = b[index] ?? null;
    if (left == null && right == null) continue;
    if (left == null) return 1;
    if (right == null) return -1;
    if (typeof left === "number" && typeof right === "number") {
      if (left !== right) return right - left;
      continue;
    }
    const l = String(left);
    const r = String(right);
    if (l !== r) return l < r ? -1 : 1;
  }
  return 0;
}
