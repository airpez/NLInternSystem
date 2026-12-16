import { describe, expect, it } from "vitest";

import { grokReasoningEffort } from "@/lib/ai-settings";
import { factorJudgmentPrompt, parseAiSuggestion, parseFactorSuggestion } from "@/lib/rubric-ai";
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
