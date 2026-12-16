import { describe, expect, it } from "vitest";

import { grokReasoningEffort } from "@/lib/ai-settings";
import { factorJudgmentPrompt, notStatedLevelId, parseAiSuggestion, parseFactorSuggestion, unusableFactorMessage } from "@/lib/rubric-ai";
import { jeremyRubric } from "@/lib/rubric";
import type { ScoreSubject } from "@/lib/rubric-score";

const rubric = jeremyRubric();

const subject: ScoreSubject = {
  answers: { start: "February" },
  resumeText: "Built a Docker pipeline and an LLM app. Authorized to work in the US.",
  hasResumeFile: true,
  appliedAt: "2026-08-01",
  applicant: {
    usBased: null,
    school: null,
    yearOrGrad: null,
    major: null,
    basedIn: null,
    keySkills: null,
    notableWork: null,
    resumeAttached: null,
    whyThisScore: null,
    emailText: null,
    gradDate: null,
    name: "Sample",
  },
};

describe("rubric AI suggestion", () => {
  it("defaults an unanswered factor to not-stated, unknown, or no deduction", () => {
    const availability = rubric.factors.find((factor) => factor.key === "availability");
    const work = rubric.factors.find((factor) => factor.key === "work_auth");
    const deduction = rubric.factors.find((factor) => factor.key === "overqualified");
    const hands = rubric.factors.find((factor) => factor.key === "hands_on");
    if (!availability || !work || !deduction || !hands) throw new Error("missing factors");
    expect(notStatedLevelId(availability.levels, availability.style)).toBe("not_stated");
    expect(notStatedLevelId(work.levels, work.style)).toBe("unknown");
    expect(notStatedLevelId(deduction.levels, deduction.style)).toBe("none");
    expect(notStatedLevelId(hands.levels, hands.style)).toBe("none");
    expect(factorJudgmentPrompt(availability, subject)).toMatch(/If this factor is not addressed, use level id not_stated/);
    expect(factorJudgmentPrompt(work, subject)).toMatch(/If this factor is not addressed, use level id unknown/);
    expect(factorJudgmentPrompt(deduction, subject)).toMatch(/If this factor is not addressed, use level id none/);
    expect(factorJudgmentPrompt(deduction, subject)).toMatch(/Never apply a negative level unless you quote a line/);
    expect(factorJudgmentPrompt(deduction, subject)).not.toMatch(/use the lowest level/);
    expect(factorJudgmentPrompt(availability, subject)).not.toMatch(/not addressed, use level id summer_2027/);
  });

  it("asks for one factor from the uploaded documents", () => {
    const prompt = factorJudgmentPrompt(rubric.factors[0], subject);
    expect(prompt).toMatch(/this one factor/);
    expect(prompt).toMatch(/Uploaded documents/);
    expect(prompt).toMatch(/Docker pipeline/);
    expect(prompt).toMatch(/Form answers/);
    expect(prompt).toMatch(/hands_on/);
    expect(prompt).not.toMatch(/tech_stack/);
    expect(prompt).not.toMatch(/us_based/);
  });

  it("uses a custom instruction and still appends the levels and JSON shape", () => {
    const tech = rubric.factors.find((factor) => factor.key === "tech_stack");
    if (!tech) throw new Error("missing tech stack");
    const custom = factorJudgmentPrompt({ ...tech, aiPrompt: "Only count tools the resume names." }, subject);
    expect(custom).toMatch(/Only count tools the resume names/);
    expect(custom).toMatch(/Return JSON only/);
    expect(custom).toMatch(/"count":/);
    expect(custom).toMatch(/devops/);
    expect(custom).not.toMatch(/count must be one of/);
    const builtIn = factorJudgmentPrompt({ ...tech, aiPrompt: "  " }, subject);
    expect(builtIn).toBe(factorJudgmentPrompt(tech, subject));
    expect(builtIn).toMatch(/count must be one of/);
  });

  it("asks a count factor for a count of areas, not a level id", () => {
    const tech = rubric.factors.find((factor) => factor.key === "tech_stack");
    if (!tech) throw new Error("missing tech stack");
    const prompt = factorJudgmentPrompt(tech, subject);
    expect(prompt).toMatch(/count of areas/);
    expect(prompt).toMatch(/count must be one of 4, 3, 2, 1, 0/);
    expect(prompt).toMatch(/4 areas = 15 points/);
    expect(prompt).not.toMatch(/lowest level/);
    expect(prompt).not.toMatch(/levelId/);
  });

  it("accepts a count, a level-shaped count, a point value, and a list of areas", () => {
    const tech = rubric.factors.find((factor) => factor.key === "tech_stack");
    const materials = rubric.factors.find((factor) => factor.key === "materials");
    if (!tech || !materials) throw new Error("missing factors");
    expect(parseFactorSuggestion('{"count":3,"reason":"Three areas.","evidence":"Docker, Python, LLM."}', tech)?.count).toBe(3);
    expect(parseFactorSuggestion('{"levelId":"2","reason":"Two areas.","evidence":"Docker and Python."}', tech)?.count).toBe(2);
    expect(parseFactorSuggestion('{"count":15,"reason":"All four.","evidence":"Docker, Python, LLM, pipeline."}', tech)?.count).toBe(4);
    expect(
      parseFactorSuggestion('{"areas":["devops","ai"],"reason":"Two.","evidence":"Docker and an LLM."}', tech)?.count,
    ).toBe(2);
    expect(parseFactorSuggestion('{"count":9,"reason":"Too many.","evidence":"x"}', tech)).toBeNull();
    expect(
      parseFactorSuggestion(
        '{"parts":{"resume":"file","note":"specific"},"reason":"Specific.","evidence":"Built the pipeline."}',
        materials,
      )?.parts,
    ).toEqual({ resume: "file", note: "specific" });
    expect(unusableFactorMessage(tech, '{"levelId":"both"}')).toMatch(/Needs a count of areas \(4, 3, 2, 1, 0\)/);
  });

  it("reads one factor's JSON and drops a level id that factor does not have", () => {
    const hands = rubric.factors[0];
    expect(parseFactorSuggestion('{"levelId":"both","reason":"Both.","evidence":"Docker and an LLM app."}', hands)?.levelId).toBe("both");
    expect(parseFactorSuggestion('{"levelId":"not-a-level","reason":"Nope.","evidence":"x"}', hands)).toBeNull();
    expect(() => parseFactorSuggestion("not json", hands)).toThrow(/JSON/);
  });

  it("sets reasoning effort low only for documented grok-4 models", () => {
    expect(grokReasoningEffort("grok", "grok-4.7")).toBe("low");
    expect(grokReasoningEffort("grok", "grok-4.7-latest")).toBe("low");
    expect(grokReasoningEffort("grok", "grok-3")).toBeUndefined();
    expect(grokReasoningEffort("ollama", "grok-4.7")).toBeUndefined();
    expect(grokReasoningEffort("custom", "grok-4.7")).toBeUndefined();
  });

  it("keeps valid levels and drops a level id the rubric does not have", () => {
    const raw = JSON.stringify({
      factors: [
        { key: "hands_on", levelId: "both", reason: "Both.", evidence: "Docker and an LLM app." },
        { key: "hands_on", levelId: "not-a-level", reason: "Nope.", evidence: "x" },
        { key: "tech_stack", count: 2, reason: "Two areas.", evidence: "Docker, Python." },
        { key: "tech_stack", count: 9, reason: "Too many.", evidence: "x" },
        { key: "missing", levelId: "both", reason: "Unknown factor.", evidence: "x" },
        { key: "materials", parts: { resume: "file", note: "specific" }, reason: "Specific.", evidence: "Built the pipeline." },
        { key: "materials", parts: { resume: "nope", note: "specific" }, reason: "Bad part.", evidence: "x" },
      ],
      flags: ["visa", "not-a-flag", "visa"],
    });
    const suggestion = parseAiSuggestion("```json\n" + raw + "\n```", rubric);
    expect(suggestion.factors.map((factor) => factor.key)).toEqual(["hands_on", "tech_stack", "materials"]);
    expect(suggestion.factors[0]?.levelId).toBe("both");
    expect(suggestion.factors[1]?.count).toBe(2);
    expect(suggestion.factors[2]?.parts).toEqual({ resume: "file", note: "specific" });
    expect(suggestion.flagIds).toEqual(["visa"]);
  });

  it("rejects a reply that is not JSON", () => {
    expect(() => parseAiSuggestion("I would score this highly.", rubric)).toThrow(/JSON/);
  });
});
