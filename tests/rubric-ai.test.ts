import { describe, expect, it } from "vitest";

import { parseAiSuggestion, rubricJudgmentPrompt } from "@/lib/rubric-ai";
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
  it("asks for every factor from the uploaded documents", () => {
    const prompt = rubricJudgmentPrompt(rubric, subject);
    expect(prompt).toMatch(/every factor/);
    expect(prompt).toMatch(/Uploaded documents/);
    expect(prompt).toMatch(/Docker pipeline/);
    expect(prompt).toMatch(/Form answers, extra context/);
    expect(prompt).toMatch(/hands_on/);
    expect(prompt).toMatch(/outside_us/);
    expect(prompt).not.toMatch(/us_based/);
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
