import type { FactorDef, LevelMap } from "@/lib/rubric";

export type FormQuestionSnapshot = {
  key: string;
  label: string;
  fieldType: string;
  options: string[] | null;
};

export type FormQuestionDiff = {
  added: string[];
  changed: string[];
  removed: { key: string; label: string }[];
};

export function formQuestionChanges(before: FormQuestionSnapshot[], after: FormQuestionSnapshot[]): FormQuestionDiff {
  const prior = new Map(before.map((question) => [question.key, question]));
  const next = new Map(after.map((question) => [question.key, question]));
  const added: string[] = [];
  const changed: string[] = [];
  const removed: { key: string; label: string }[] = [];

  for (const question of after) {
    const existing = prior.get(question.key);
    if (!existing) {
      added.push(question.label);
      continue;
    }
    if (
      existing.label !== question.label ||
      existing.fieldType !== question.fieldType ||
      !sameOptions(existing.options, question.options)
    ) {
      changed.push(question.label);
    }
  }
  for (const question of before) {
    if (!next.has(question.key)) removed.push({ key: question.key, label: question.label });
  }
  return { added, changed, removed };
}

export function formKeysOnFactor(factor: Pick<FactorDef, "levels" | "areas" | "parts">): string[] {
  const keys: string[] = [];
  const take = (map?: LevelMap) => {
    if (map?.source === "form") keys.push(map.key);
  };
  for (const level of factor.levels ?? []) take(level.map);
  for (const area of factor.areas ?? []) take(area.map);
  for (const part of factor.parts ?? []) {
    for (const level of part.levels) take(level.map);
  }
  return keys;
}

export function factorsLosingFormKeys(factors: { name: string; keys: string[] }[], removedKeys: string[]): string[] {
  const gone = new Set(removedKeys);
  const names = factors.filter((factor) => factor.keys.some((key) => gone.has(key))).map((factor) => factor.name);
  return [...new Set(names)];
}

export function shouldOfferRubricUpdate(diff: FormQuestionDiff, lostFactorNames: string[]) {
  return diff.added.length > 0 || diff.changed.length > 0 || lostFactorNames.length > 0;
}

export function unmappedFormQuestions<T extends { key: string }>(questions: T[], factors: Pick<FactorDef, "levels" | "areas" | "parts">[]) {
  const used = new Set(factors.flatMap((factor) => formKeysOnFactor(factor)));
  return questions.filter((question) => !used.has(question.key));
}

function sameOptions(left: string[] | null, right: string[] | null) {
  const a = left ?? [];
  const b = right ?? [];
  return a.length === b.length && a.every((item, index) => item === b[index]);
}
