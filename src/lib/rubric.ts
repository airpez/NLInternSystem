/**
 * A rubric is a versioned label sheet for one position.
 * Scores, tiers, cutoffs, and flags never change stage and never hide anyone.
 */

export const RUBRIC_STATUSES = ["draft", "approved", "archived"] as const;
export type RubricStatus = (typeof RUBRIC_STATUSES)[number];

export const FACTOR_STYLES = ["pick_one", "count", "sum_parts", "bonus", "deduction"] as const;
export type FactorStyle = (typeof FACTOR_STYLES)[number];

export const APPLICANT_FIELDS = [
  "us_based",
  "school",
  "year_or_grad",
  "major",
  "based_in",
  "key_skills",
  "notable_work",
  "resume_attached",
  "why_this_score",
  "email_text",
  "grad_date",
  "name",
] as const;
export type ApplicantField = (typeof APPLICANT_FIELDS)[number];

export type MapOp = "equals" | "contains" | "contains_any" | "present" | "absent" | "boolean";

export type LevelMap =
  | { source: "form"; key: string; op: Exclude<MapOp, "boolean">; value?: string | string[] }
  | { source: "applicant"; key: ApplicantField; op: MapOp; value?: string | string[] }
  | { source: "resume_file"; op: "present" | "absent" };

export type LevelDef = {
  id: string;
  label: string;
  points: number;
  earns: string;
  map?: LevelMap;
  fallback?: boolean;
};

export type CountArea = {
  id: string;
  label: string;
  detail: string;
  map?: LevelMap;
};

export type SumPart = {
  id: string;
  name: string;
  levels: LevelDef[];
};

export type FactorDef = {
  key: string;
  name: string;
  maxPoints: number;
  why: string;
  sortOrder: number;
  style: FactorStyle;
  levels?: LevelDef[];
  areas?: CountArea[];
  countPoints?: { count: number; points: number }[];
  parts?: SumPart[];
};

export type CutoffEffect =
  | { type: "not_eligible" }
  | { type: "cap_total"; cap: number }
  | { type: "move_to_bank"; bank: string };

export type FactorLevelWhen = { type: "factor_level"; factorKey: string; levelId: string };

export type FlagWhen =
  | { type: "applicant_boolean"; field: "us_based"; equals: boolean | null }
  | { type: "text_contains"; terms: string[] }
  | { type: "no_resume_file" }
  | FactorLevelWhen;

export type RubricRules = {
  cutoffs: { id: string; label: string; when: FactorLevelWhen; effect: CutoffEffect }[];
  flags: { id: string; label: string; when: FlagWhen }[];
  tiers: { label: string; min: number }[];
  notEligibleTier: string;
  notEligibleCutoffs: string[];
  tieBreak: ({ type: "factor"; factorKey: string } | { type: "earlier_application" })[];
  switches: { id: string; label: string; enabled: boolean; factorKey: string }[];
};

export type RubricDraft = {
  title: string;
  factors: FactorDef[];
  rules: RubricRules;
};

export const JEREMY_RUBRIC_TITLE = "Proposed Dec 15";

export function emptyRules(): RubricRules {
  return {
    cutoffs: [],
    flags: [],
    tiers: [
      { label: "Interview", min: 80 },
      { label: "Maybe", min: 65 },
      { label: "Pass", min: 0 },
    ],
    notEligibleTier: "Not eligible",
    notEligibleCutoffs: [],
    tieBreak: [{ type: "earlier_application" }],
    switches: [],
  };
}

export function blankRubric(): RubricDraft {
  return {
    title: "Draft rubric",
    factors: [
      {
        key: "factor",
        name: "Factor",
        maxPoints: 0,
        why: "",
        sortOrder: 0,
        style: "pick_one",
        levels: [
          { id: "high", label: "High", points: 0, earns: "" },
          { id: "low", label: "Low", points: 0, earns: "" },
        ],
      },
    ],
    rules: emptyRules(),
  };
}

export function derivedMax(factor: FactorDef): number {
  if (factor.style === "deduction") return 0;
  if (factor.style === "count") {
    return Math.max(0, ...(factor.countPoints ?? []).map((row) => row.points));
  }
  if (factor.style === "sum_parts") {
    return (factor.parts ?? []).reduce((sum, part) => sum + Math.max(0, ...part.levels.map((level) => level.points)), 0);
  }
  return Math.max(0, ...(factor.levels ?? []).map((level) => level.points));
}

/** Highest points a rubric can award before deductions. Warn in the UI when this is not 100. */
export function positiveMax(factors: FactorDef[]): number {
  return factors.reduce((sum, factor) => sum + derivedMax(factor), 0);
}

export function withDerivedMax(factor: FactorDef): FactorDef {
  return { ...factor, maxPoints: derivedMax(factor) };
}

export function jeremyRubric(): RubricDraft {
  return {
    title: JEREMY_RUBRIC_TITLE,
    factors: [
      {
        key: "hands_on",
        name: "Hands-on relevant work",
        maxPoints: 30,
        why: "Shipped infrastructure plus an AI or automation build is the work this internship needs.",
        sortOrder: 0,
        style: "pick_one",
        levels: [
          {
            id: "both",
            label: "Infrastructure and AI",
            points: 30,
            earns:
              "Built or shipped work showing both infrastructure (Docker, CI/CD, cloud hosting, Linux servers, monitoring) and an AI or automation build (LLM or agent app, workflow automation, data pipeline).",
          },
          { id: "one", label: "One of the two", points: 22, earns: "Shows one of those two, not both." },
          {
            id: "projects",
            label: "Real projects",
            points: 14,
            earns: "Real projects (apps, models, data analysis, tools) but neither infrastructure nor an AI build.",
          },
          {
            id: "coursework",
            label: "Coursework or a claim",
            points: 6,
            earns: "Coursework, one unnamed project, or a general claim.",
          },
          { id: "none", label: "Nothing technical", points: 0, earns: "Skills list only, or nothing technical." },
        ],
      },
      {
        key: "tech_stack",
        name: "Tech stack match",
        maxPoints: 15,
        why: "The stack should overlap the tools the team already uses.",
        sortOrder: 1,
        style: "count",
        areas: [
          { id: "devops", label: "DevOps and cloud", detail: "Docker, CI/CD, AWS, Azure, GCP, Linux, Kubernetes" },
          { id: "backend", label: "Python or backend APIs", detail: "Python or backend APIs" },
          { id: "ai", label: "AI, ML, or LLM tools", detail: "AI, ML, or LLM tools" },
          { id: "automation", label: "Automation or data pipelines", detail: "Workflow automation, data pipelines, or internal tools" },
        ],
        countPoints: [
          { count: 4, points: 15 },
          { count: 3, points: 11 },
          { count: 2, points: 7 },
          { count: 1, points: 3 },
          { count: 0, points: 0 },
        ],
      },
      {
        key: "availability",
        name: "Availability for a Feb 1 start",
        maxPoints: 15,
        why: "The internship starts February 1.",
        sortOrder: 2,
        style: "pick_one",
        levels: [
          { id: "feb", label: "Feb 1 or now", points: 15, earns: "Can start Feb 1 or earlier for the full term, or is available now." },
          { id: "part_time", label: "Part time or flexible", points: 10, earns: "Part time only (about 20 hours a week) or flexible." },
          { id: "not_stated", label: "Not stated", points: 7, earns: "Start date is not stated." },
          { id: "april", label: "April or later", points: 4, earns: "April or later in the spring." },
          { id: "summer_2027", label: "Summer 2027 or later", points: 0, earns: "Summer 2027 or later only." },
        ],
      },
      {
        key: "level_stage",
        name: "Level or stage",
        maxPoints: 10,
        why: "The seat is for a current student or a recent graduate.",
        sortOrder: 3,
        style: "pick_one",
        levels: [
          {
            id: "early_grad",
            label: "Master's or grad 2028",
            points: 10,
            earns: "Master's student, expected graduation 2028 or earlier, or finished within the last year.",
          },
          {
            id: "later_grad",
            label: "Grad 2029 or community college",
            points: 8,
            earns: "Expected graduation 2029 or later, or community college.",
          },
          { id: "not_stated", label: "Year not stated", points: 5, earns: "Student or graduate, year not stated." },
          { id: "graduated_earlier", label: "Graduated over a year ago", points: 3, earns: "Graduated more than a year ago." },
          { id: "high_school", label: "High school", points: 0, earns: "High school student." },
        ],
      },
      {
        key: "work_auth",
        name: "Work authorization",
        maxPoints: 10,
        why: "The person needs to be able to work in the US. Someone outside the US stays on the list and is flagged.",
        sortOrder: 4,
        style: "pick_one",
        levels: [
          {
            id: "authorized",
            label: "US-based or authorized",
            points: 10,
            earns: "US-based or authorized to work in the US.",
            map: { source: "applicant", key: "us_based", op: "boolean", value: "true" },
          },
          {
            id: "unknown",
            label: "Unknown",
            points: 5,
            earns: "Work authorization is unknown.",
            map: { source: "applicant", key: "us_based", op: "boolean", value: "null" },
          },
          {
            id: "needs_visa",
            label: "Needs visa or outside the US",
            points: 0,
            earns: "Needs visa, sponsorship, CPT, or OPT, or is outside the US.",
            map: { source: "applicant", key: "us_based", op: "boolean", value: "false" },
          },
        ],
      },
      {
        key: "applied_for",
        name: "Applied for the internship",
        maxPoints: 5,
        why: "This list is for the internship, not a full-time seat.",
        sortOrder: 5,
        style: "pick_one",
        levels: [
          { id: "internship", label: "Applied for the internship", points: 5, earns: "Applied for the internship." },
          {
            id: "general",
            label: "General inquiry",
            points: 3,
            earns: "General inquiry, open to an internship, part-time, or entry-level role.",
          },
          {
            id: "full_time_only",
            label: "Full-time only",
            points: 0,
            earns: "Applied for FDE or a full-time role only.",
          },
        ],
      },
      {
        key: "materials",
        name: "Application quality and materials",
        maxPoints: 10,
        why: "A resume file and a specific note show what the person would actually work on.",
        sortOrder: 6,
        style: "sum_parts",
        parts: [
          {
            id: "resume",
            name: "Resume",
            levels: [
              { id: "file", label: "File attached", points: 4, earns: "Resume file attached.", map: { source: "resume_file", op: "present" } },
              {
                id: "link",
                label: "Drive link only",
                points: 2,
                earns: "Drive link only.",
                map: { source: "applicant", key: "resume_attached", op: "present" },
              },
              { id: "none", label: "None", points: 0, earns: "No resume.", fallback: true },
            ],
          },
          {
            id: "note",
            name: "Note",
            levels: [
              {
                id: "specific",
                label: "Names projects and tools",
                points: 6,
                earns: "Names specific projects or tools and what they would work on.",
              },
              { id: "some", label: "Some specifics", points: 3, earns: "Some specifics, but broad." },
              { id: "generic", label: "Generic", points: 0, earns: "Generic note." },
            ],
          },
        ],
      },
      {
        key: "liberty",
        name: "Liberty bonus",
        maxPoints: 5,
        why: "Liberty University is a bonus, not a requirement.",
        sortOrder: 7,
        style: "bonus",
        levels: [
          {
            id: "yes",
            label: "Liberty University",
            points: 5,
            earns: "Attends or graduated from Liberty University.",
            map: { source: "applicant", key: "school", op: "contains", value: "liberty" },
          },
          { id: "no", label: "Not Liberty", points: 0, earns: "Does not name Liberty University.", fallback: true },
        ],
      },
      {
        key: "overqualified",
        name: "Overqualified deduction",
        maxPoints: 0,
        why: "A senior engineer is a poor fit for an intern seat. Internships, part-time, and school work do not count.",
        sortOrder: 8,
        style: "deduction",
        levels: [
          {
            id: "senior",
            label: "Five or more years, or a senior title",
            points: -20,
            earns: "Five or more years of full-time engineering, or a senior, lead, staff, or architect title.",
          },
          {
            id: "mid",
            label: "Three or more years",
            points: -10,
            earns: "Three or more years, or a finished master's plus one or more years of full-time industry engineering.",
          },
          { id: "none", label: "No deduction", points: 0, earns: "Otherwise. Internships, part-time, and school work do not count." },
        ],
      },
    ],
    rules: {
      cutoffs: [
        {
          id: "X1",
          label: "High school student",
          when: { type: "factor_level", factorKey: "level_stage", levelId: "high_school" },
          effect: { type: "not_eligible" },
        },
        {
          id: "X2",
          label: "Applied for FDE or full-time only",
          when: { type: "factor_level", factorKey: "applied_for", levelId: "full_time_only" },
          effect: { type: "move_to_bank", bank: "FDE bank" },
        },
        {
          id: "X3",
          label: "Business-only, no technical work named",
          when: { type: "factor_level", factorKey: "hands_on", levelId: "none" },
          effect: { type: "not_eligible" },
        },
        {
          id: "X4",
          label: "Cannot start until summer 2027 or later",
          when: { type: "factor_level", factorKey: "availability", levelId: "summer_2027" },
          effect: { type: "cap_total", cap: 79 },
        },
      ],
      flags: [
        { id: "outside_us", label: "Outside the US", when: { type: "applicant_boolean", field: "us_based", equals: false } },
        { id: "visa", label: "Visa or CPT", when: { type: "text_contains", terms: ["visa", "cpt", "opt", "sponsorship"] } },
        {
          id: "auth_unknown",
          label: "Work authorization unknown",
          when: { type: "applicant_boolean", field: "us_based", equals: null },
        },
        { id: "no_resume", label: "No resume file", when: { type: "no_resume_file" } },
      ],
      tiers: [
        { label: "Interview", min: 80 },
        { label: "Maybe", min: 65 },
        { label: "Pass", min: 0 },
      ],
      notEligibleTier: "Not eligible",
      notEligibleCutoffs: ["X1", "X3"],
      tieBreak: [
        { type: "factor", factorKey: "availability" },
        { type: "factor", factorKey: "hands_on" },
        { type: "earlier_application" },
      ],
      switches: [
        {
          id: "score_abroad_same_as_us",
          label: "Score applicants abroad the same as US",
          enabled: false,
          factorKey: "work_auth",
        },
      ],
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asLevel(value: unknown): LevelDef | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || typeof value.label !== "string" || typeof value.points !== "number") return null;
  const level: LevelDef = {
    id: value.id,
    label: value.label,
    points: value.points,
    earns: typeof value.earns === "string" ? value.earns : "",
  };
  if (value.fallback === true) level.fallback = true;
  if (isRecord(value.map) && typeof value.map.source === "string" && typeof value.map.op === "string") {
    level.map = value.map as LevelMap;
  }
  return level;
}

export function normalizeFactor(factor: FactorDef, sortOrder: number): FactorDef {
  const next = withDerivedMax({ ...factor, sortOrder });
  if (next.style === "deduction") {
    next.levels = (next.levels ?? []).map((level) => ({ ...level, points: Math.min(0, level.points) }));
    next.maxPoints = 0;
  }
  return next;
}

export function parseRubricDraft(value: unknown): RubricDraft | null {
  if (!isRecord(value) || !Array.isArray(value.factors) || !isRecord(value.rules)) return null;
  const factors: FactorDef[] = [];
  for (const [index, raw] of value.factors.entries()) {
    if (!isRecord(raw) || typeof raw.key !== "string" || typeof raw.name !== "string") return null;
    if (!FACTOR_STYLES.includes(raw.style as FactorStyle)) return null;
    const factor: FactorDef = {
      key: raw.key.trim(),
      name: raw.name.trim(),
      maxPoints: 0,
      why: typeof raw.why === "string" ? raw.why : "",
      sortOrder: index,
      style: raw.style as FactorStyle,
    };
    if (!factor.key || !factor.name) return null;
    if (Array.isArray(raw.levels)) {
      factor.levels = raw.levels.map(asLevel).filter((level): level is LevelDef => Boolean(level));
    }
    if (Array.isArray(raw.areas)) {
      factor.areas = raw.areas.flatMap((area) => {
        if (!isRecord(area) || typeof area.id !== "string" || typeof area.label !== "string") return [];
        const next: CountArea = {
          id: area.id,
          label: area.label,
          detail: typeof area.detail === "string" ? area.detail : "",
        };
        if (isRecord(area.map)) next.map = area.map as LevelMap;
        return [next];
      });
    }
    if (Array.isArray(raw.countPoints)) {
      factor.countPoints = raw.countPoints.flatMap((row) => {
        if (!isRecord(row) || typeof row.count !== "number" || typeof row.points !== "number") return [];
        return [{ count: row.count, points: row.points }];
      });
    }
    if (Array.isArray(raw.parts)) {
      factor.parts = raw.parts.flatMap((part) => {
        if (!isRecord(part) || typeof part.id !== "string" || typeof part.name !== "string" || !Array.isArray(part.levels)) {
          return [];
        }
        return [{ id: part.id, name: part.name, levels: part.levels.map(asLevel).filter((level): level is LevelDef => Boolean(level)) }];
      });
    }
    factors.push(normalizeFactor(factor, index));
  }
  if (new Set(factors.map((factor) => factor.key)).size !== factors.length) return null;
  const rules = value.rules as RubricRules;
  if (!Array.isArray(rules.cutoffs) || !Array.isArray(rules.flags) || !Array.isArray(rules.tiers)) return null;
  return {
    title: typeof value.title === "string" && value.title.trim() ? value.title.trim() : "Draft rubric",
    factors,
    rules,
  };
}
