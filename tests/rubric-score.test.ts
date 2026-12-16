import { describe, expect, it } from "vitest";

import { jeremyRubric, positiveMax } from "@/lib/rubric";
import {
  combineDocumentText,
  clampDisplayedScore,
  compareScoreOrder,
  displayScore,
  judgmentPrompt,
  scoreRubric,
  type ReviewerPicks,
  type ScoreSubject,
} from "@/lib/rubric-score";

const rubric = { id: "rubric-1", version: 1, ...jeremyRubric() };

function subject(patch: {
  answers?: ScoreSubject["answers"];
  resumeText?: string;
  hasResumeFile?: boolean;
  appliedAt?: string | null;
  applicant?: Partial<ScoreSubject["applicant"]>;
} = {}): ScoreSubject {
  return {
    answers: patch.answers ?? {},
    resumeText: patch.resumeText ?? "",
    hasResumeFile: patch.hasResumeFile ?? false,
    appliedAt: patch.appliedAt ?? "2026-08-01",
    applicant: {
      usBased: true,
      school: "State University",
      yearOrGrad: null,
      major: null,
      basedIn: "Austin, TX",
      keySkills: null,
      notableWork: null,
      resumeAttached: null,
      whyThisScore: null,
      emailText: null,
      gradDate: null,
      name: "Sample",
      ...patch.applicant,
    },
  };
}

function picks(input: Record<string, string | number | Record<string, string>>): ReviewerPicks {
  const next: ReviewerPicks = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === "number") next[key] = { count: value };
    else if (typeof value === "string") next[key] = { levelId: value };
    else next[key] = { parts: value };
  }
  return next;
}

const full = {
  hands_on: "both",
  tech_stack: 4,
  availability: "feb",
  level_stage: "early_grad",
  work_auth: "authorized",
  applied_for: "internship",
  materials: { resume: "file", note: "specific" },
  liberty: "no",
  overqualified: "none",
};

describe("position rubric", () => {
  it("adds Jeremy's factors to a max of 100 and leaves the deduction off that total", () => {
    expect(positiveMax(rubric.factors)).toBe(100);
    expect(rubric.factors.find((factor) => factor.key === "overqualified")?.maxPoints).toBe(0);
    expect(rubric.title).toBe("Proposed Dec 15");
  });

  it("matches Jeremy's manual totals when those levels are chosen", () => {
    const sheets: [string, number, Record<string, string | number | Record<string, string>>][] = [
      ["Hengli Wang", 90, { ...full, level_stage: "later_grad", materials: { resume: "file", note: "some" } }],
      ["Rishi Sadineni", 88, { ...full, level_stage: "later_grad", materials: { resume: "link", note: "some" } }],
      ["Shobhit Mishra", 85, { ...full, availability: "part_time", level_stage: "later_grad", materials: { resume: "file", note: "some" } }],
      ["Piyush Patni", 85, { ...full, availability: "part_time", level_stage: "later_grad", materials: { resume: "file", note: "some" } }],
      ["Rishith Dadi", 85, { ...full, availability: "part_time", level_stage: "later_grad", materials: { resume: "file", note: "some" } }],
      ["Fedi Limem", 82, { ...full, hands_on: "one", materials: { resume: "link", note: "some" } }],
      ["Shubham Padkonde", 79, { ...full, hands_on: "one", level_stage: "later_grad", materials: { resume: "file", note: "generic" } }],
      ["Shane Adigun", 79, { ...full, hands_on: "one", level_stage: "later_grad", materials: { resume: "file", note: "generic" } }],
    ];
    for (const [name, total, chosen] of sheets) {
      const scored = scoreRubric({ rubric, subject: subject({ applicant: { name } }), picks: picks(chosen) });
      expect(scored.total, name).toBe(total);
      expect(scored.tier, name).toBe(total >= 80 ? "Interview" : "Maybe");
      expect(scored.complete).toBe(true);
      expect(scored).not.toHaveProperty("stage");
    }
  });

  it("does not match applicant fields and leaves every factor for a person", () => {
    expect(JSON.stringify(rubric.factors)).not.toContain('"map"');
    const scored = scoreRubric({
      rubric,
      subject: subject({
        hasResumeFile: false,
        resumeText: "I will need CPT sponsorship next summer.",
        applicant: { usBased: false, school: "Liberty University", emailText: "I need CPT sponsorship" },
      }),
    });
    expect(scored.factors.every((factor) => factor.auto == null)).toBe(true);
    const authorized = scoreRubric({
      rubric,
      subject: subject({ hasResumeFile: true, applicant: { usBased: true, school: "Liberty University" } }),
    });
    expect(authorized.factors.find((factor) => factor.key === "work_auth")?.auto).toBeNull();
    expect(JSON.stringify(authorized.factors)).not.toContain("US-based: yes");
    expect(scored.factors.every((factor) => factor.applied == null)).toBe(true);
    expect(scored.manualKeys).toContain("hands_on");
    expect(scored.manualKeys).toContain("work_auth");
    expect(scored.manualKeys).toContain("liberty");
    expect(scored.complete).toBe(false);
    expect(scored.total).toBeNull();
    expect(scored.tier).toBeNull();
    expect(scored.flags.map((flag) => flag.id)).toEqual(["visa", "no_resume"]);
    expect(() => scoreRubric({ rubric, subject: subject() })).not.toThrow();
  });

  it("keeps a reviewer override beside the auto value", () => {
    const scored = scoreRubric({
      rubric,
      subject: subject(),
      picks: picks({ ...full, work_auth: "needs_visa" }),
    });
    const work = scored.factors.find((factor) => factor.key === "work_auth");
    expect(work?.auto).toBeNull();
    expect(work?.reviewer?.points).toBe(0);
    expect(work?.applied?.points).toBe(0);
    expect(scored.total).toBe(85);
  });

  it("applies only the largest deduction", () => {
    const custom = {
      ...rubric,
      factors: rubric.factors.map((factor) =>
        factor.key === "overqualified"
          ? {
              ...factor,
              levels: [
                {
                  id: "senior",
                  label: "Senior",
                  points: -20,
                  earns: "Senior title",
                  map: { source: "applicant" as const, key: "notable_work" as const, op: "contains" as const, value: "staff" },
                },
                {
                  id: "mid",
                  label: "Mid",
                  points: -10,
                  earns: "Three years",
                  map: { source: "applicant" as const, key: "notable_work" as const, op: "contains" as const, value: "engineer" },
                },
                { id: "none", label: "None", points: 0, earns: "Otherwise", fallback: true },
              ],
            }
          : factor,
      ),
    };
    const chosen = { ...full } as Record<string, string | number | Record<string, string>>;
    delete chosen.overqualified;
    const scored = scoreRubric({
      rubric: custom,
      subject: subject({ applicant: { notableWork: "Staff engineer" } }),
      picks: picks(chosen),
    });
    const deduction = scored.factors.find((factor) => factor.key === "overqualified");
    expect(deduction?.auto?.points).toBe(-20);
    expect(deduction?.reviewer).toBeNull();
    expect(scored.rawTotal).toBe(75);
  });

  it("caps, banks, and marks not eligible without a stage change", () => {
    const capped = scoreRubric({
      rubric,
      subject: subject(),
      picks: picks({ ...full, availability: "summer_2027" }),
    });
    expect(capped.rawTotal).toBe(80);
    expect(capped.total).toBe(79);
    expect(capped.tier).toBe("Maybe");
    expect(capped.cutoffs.map((cutoff) => cutoff.id)).toContain("X4");

    const school = scoreRubric({
      rubric,
      subject: subject(),
      picks: picks({ ...full, level_stage: "high_school" }),
    });
    expect(school.tier).toBe("Not eligible");
    expect(school.cutoffs.map((cutoff) => cutoff.id)).toContain("X1");
    expect(school).not.toHaveProperty("stage");

    const bank = scoreRubric({
      rubric,
      subject: subject(),
      picks: picks({ ...full, applied_for: "full_time_only" }),
    });
    expect(bank.bank).toBe("FDE bank");
    expect(bank.ranked).toBe(false);
    expect(bank.tier).toBe("Interview");
  });

  it("scores the outside-US level at the US points only when the switch is on", () => {
    const abroad = subject({ resumeText: "Based in Berlin and needs a visa." });
    const off = scoreRubric({ rubric, subject: abroad, picks: picks({ work_auth: "needs_visa" }) });
    expect(off.factors.find((factor) => factor.key === "work_auth")?.applied?.points).toBe(0);
    expect(off.flags.map((flag) => flag.id)).toContain("outside_us");
    expect(off.flags.map((flag) => flag.id)).toContain("visa");

    const on = scoreRubric({
      rubric: {
        ...rubric,
        rules: {
          ...rubric.rules,
          switches: rubric.rules.switches.map((item) => ({ ...item, enabled: true })),
        },
      },
      subject: abroad,
      picks: picks({ work_auth: "needs_visa" }),
    });
    expect(on.factors.find((factor) => factor.key === "work_auth")?.applied?.points).toBe(10);
    expect(on.factors.find((factor) => factor.key === "work_auth")?.applied?.evidence).toMatch(/Switch on/);
    expect(on.flags.map((flag) => flag.id)).toContain("outside_us");
    expect(on.flags.map((flag) => flag.id)).toContain("visa");
  });

  it("breaks ties by start date, then hands-on, then earlier application", () => {
    const later = { total: 85, tieBreak: [15, 30, "2026-09-01"] as (number | string | null)[] };
    const earlier = { total: 85, tieBreak: [15, 30, "2026-08-01"] as (number | string | null)[] };
    const strongerHands = { total: 85, tieBreak: [15, 22, "2026-01-01"] as (number | string | null)[] };
    const soonerStart = { total: 85, tieBreak: [10, 30, "2026-01-01"] as (number | string | null)[] };
    expect(compareScoreOrder(earlier, later)).toBeLessThan(0);
    expect(compareScoreOrder(later, strongerHands)).toBeLessThan(0);
    expect(compareScoreOrder(soonerStart, earlier)).toBeGreaterThan(0);
    expect(compareScoreOrder({ total: null, tieBreak: [] }, { total: 1, tieBreak: [] })).toBeGreaterThan(0);
  });

  it("joins resume text with extracted document text for the model", () => {
    const text = combineDocumentText("Resume line.", [{ extractedText: "Application PDF line." }, { extractedText: "  " }]);
    expect(text).toBe("Resume line.\n\nApplication PDF line.");
  });

  it("tells a model to use the lowest supported level and to quote evidence", () => {
    const prompt = judgmentPrompt(rubric.factors[0], subject({ resumeText: "Built a Docker pipeline." }));
    expect(prompt).toMatch(/lowest level the evidence supports/);
    expect(prompt).toMatch(/not stated/);
    expect(prompt).toMatch(/Never guess/);
    expect(prompt).toMatch(/Quote the evidence/);
    expect(prompt).toMatch(/Uploaded documents/);
    expect(prompt).toMatch(/Docker pipeline/);
    expect(prompt).not.toMatch(/us_based/);
  });

  it("keeps a failed factor's error and leaves the total blank until that factor is scored", () => {
    const scored = scoreRubric({
      rubric,
      subject: subject(),
      ai: {
        factors: [],
        flagIds: [],
        errors: [{ key: "tech_stack", message: "Needs a count of areas (4, 3, 2, 1, 0). Reply: {\"levelId\":\"both\"}" }],
      },
      aiAvailable: true,
    });
    expect(scored.total).toBeNull();
    expect(scored.tier).toBeNull();
    expect(scored.aiInput?.errors?.find((item) => item.key === "tech_stack")?.message).toMatch(/count of areas/);
    expect(scored.factors.find((factor) => factor.key === "tech_stack")?.ai).toBeNull();
  });

  it("lets an AI suggestion set the total and lets a reviewer replace one factor", () => {
    const ai = {
      factors: [
        { key: "hands_on", levelId: "both", reason: "Both kinds of work.", evidence: "Shipped a Docker pipeline and an LLM app." },
        { key: "tech_stack", count: 4, reason: "All four areas.", evidence: "Docker, Python, an LLM tool, and a data pipeline." },
        { key: "availability", levelId: "feb", reason: "Can start in February.", evidence: "Available February 1." },
        { key: "level_stage", levelId: "early_grad", reason: "Finishes this year.", evidence: "M.S. expected 2027." },
        { key: "work_auth", levelId: "authorized", reason: "Authorized.", evidence: "Authorized to work in the US." },
        { key: "applied_for", levelId: "internship", reason: "Asked for the internship.", evidence: "Applying for the internship." },
        { key: "materials", parts: { resume: "file", note: "specific" }, reason: "Specific resume.", evidence: "Built the deploy pipeline." },
        { key: "liberty", levelId: "no", reason: "Another school.", evidence: "State University." },
        { key: "overqualified", levelId: "none", reason: "No senior title.", evidence: "Intern, 2025." },
      ],
      flagIds: ["visa"],
    };
    const scored = scoreRubric({
      rubric,
      subject: subject({ resumeText: "Authorized to work in the US." }),
      ai,
      aiAvailable: true,
      aiElapsedMs: 1800,
    });
    expect(scored.total).toBe(95);
    expect(scored.tier).toBe("Interview");
    expect(scored.complete).toBe(true);
    expect(scored.aiAvailable).toBe(true);
    expect(scored.factors.find((factor) => factor.key === "hands_on")?.ai?.reason).toBe("Both kinds of work.");
    expect(scored.flags.map((flag) => flag.id)).toContain("visa");
    expect(scored).not.toHaveProperty("stage");

    const overridden = scoreRubric({
      rubric,
      subject: subject(),
      ai,
      picks: picks({ hands_on: "none" }),
      aiAvailable: true,
    });
    const hands = overridden.factors.find((factor) => factor.key === "hands_on");
    expect(hands?.ai?.points).toBe(30);
    expect(hands?.reviewer?.points).toBe(0);
    expect(hands?.applied?.points).toBe(0);
    expect(overridden.tier).toBe("Not eligible");
    expect(overridden.cutoffs.map((cutoff) => cutoff.id)).toContain("X3");
  });

  it("displays a mixed reviewer and AI total, counts a miss as 0, and clamps to 1..100", () => {
    const ai = {
      factors: [
        { key: "hands_on", levelId: "both", reason: "Both.", evidence: "Docker and an LLM." },
        { key: "tech_stack", count: 4, reason: "Four.", evidence: "Docker, Python, LLM, pipeline." },
        { key: "availability", levelId: "feb", reason: "February.", evidence: "Available February 1." },
        { key: "level_stage", levelId: "early_grad", reason: "Early.", evidence: "M.S. 2027." },
        { key: "work_auth", levelId: "authorized", reason: "Authorized.", evidence: "Authorized to work in the US." },
        { key: "applied_for", levelId: "internship", reason: "Internship.", evidence: "Applying for the internship." },
        { key: "materials", parts: { resume: "file", note: "specific" }, reason: "Specific.", evidence: "Built the pipeline." },
        { key: "liberty", levelId: "no", reason: "Other school.", evidence: "State University." },
        { key: "overqualified", levelId: "none", reason: "No deduction.", evidence: "Intern, 2025." },
      ],
      flagIds: [],
    };
    const mixed = scoreRubric({ rubric, subject: subject(), ai, picks: picks({ hands_on: "one" }) });
    const shown = displayScore(mixed.factors, rubric.rules);
    expect(mixed.complete).toBe(true);
    expect(shown.total).toBe(87);
    expect(shown.tier).toBe("Interview");
    expect(shown.aiSuggested).toBe(true);
    expect(shown.missing).toBe(0);

    const missed = scoreRubric({
      rubric,
      subject: subject(),
      ai: { factors: ai.factors.filter((factor) => factor.key !== "tech_stack"), flagIds: [] },
    });
    expect(missed.complete).toBe(false);
    expect(missed.total).toBeNull();
    const open = displayScore(missed.factors, rubric.rules);
    expect(open.total).toBe(80);
    expect(open.missing).toBe(1);
    expect(open.tier).toBe("Interview");

    const late = scoreRubric({ rubric, subject: subject(), ai, picks: picks({ availability: "summer_2027" }) });
    expect(displayScore(late.factors, rubric.rules)).toMatchObject({ total: 79, tier: "Maybe" });
    expect(clampDisplayedScore(140)).toBe(100);
    expect(clampDisplayedScore(-20)).toBe(1);
    expect(clampDisplayedScore(0)).toBe(1);
  });
});
