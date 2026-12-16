import { describe, expect, it } from "vitest";

import {
  factorsLosingFormKeys,
  formQuestionChanges,
  shouldOfferRubricUpdate,
  unmappedFormQuestions,
  type FormQuestionSnapshot,
} from "@/lib/form-question-changes";

const base: FormQuestionSnapshot[] = [
  { key: "name", label: "Name", fieldType: "text", options: null },
  { key: "school", label: "School", fieldType: "select", options: ["State", "Private"] },
];

describe("form question changes", () => {
  it("ignores a pure reorder and an unchanged save", () => {
    const reordered = [base[1], base[0]];
    const diff = formQuestionChanges(base, reordered);
    expect(diff).toEqual({ added: [], changed: [], removed: [] });
    expect(shouldOfferRubricUpdate(diff, [])).toBe(false);
    expect(shouldOfferRubricUpdate(formQuestionChanges(base, base), [])).toBe(false);
  });

  it("notices a new question and a label, type, or options change", () => {
    const added = formQuestionChanges(base, [...base, { key: "portfolio", label: "Portfolio", fieldType: "url", options: null }]);
    expect(added.added).toEqual(["Portfolio"]);
    expect(shouldOfferRubricUpdate(added, [])).toBe(true);

    const relabeled = formQuestionChanges(base, [{ ...base[0], label: "Full name" }, base[1]]);
    expect(relabeled.changed).toEqual(["Full name"]);

    const retyped = formQuestionChanges(base, [base[0], { ...base[1], fieldType: "text" }]);
    expect(retyped.changed).toEqual(["School"]);

    const reoptioned = formQuestionChanges(base, [base[0], { ...base[1], options: ["Private", "State"] }]);
    expect(reoptioned.changed).toEqual(["School"]);
  });

  it("names the factor that lost a mapping when a question is deleted", () => {
    const diff = formQuestionChanges(base, [base[0]]);
    expect(diff.removed).toEqual([{ key: "school", label: "School" }]);
    expect(shouldOfferRubricUpdate(diff, [])).toBe(false);
    const lost = factorsLosingFormKeys(
      [
        { name: "School match", keys: ["school"] },
        { name: "Hands-on work", keys: ["portfolio"] },
      ],
      diff.removed.map((question) => question.key),
    );
    expect(lost).toEqual(["School match"]);
    expect(shouldOfferRubricUpdate(diff, lost)).toBe(true);
  });

  it("marks form questions that no factor maps", () => {
    const open = unmappedFormQuestions(base, [
      { levels: [{ id: "a", label: "A", points: 1, earns: "", map: { source: "form", key: "name", op: "present" } }] },
    ]);
    expect(open.map((question) => question.key)).toEqual(["school"]);
  });
});
