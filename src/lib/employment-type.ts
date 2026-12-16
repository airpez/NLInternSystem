export const EMPLOYMENT_TYPES = ["intern", "full_time", "part_time", "contract"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  intern: "Intern",
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
};

export function parseEmploymentType(value: string | null | undefined): EmploymentType | null {
  if (!value) return null;
  return (EMPLOYMENT_TYPES as readonly string[]).includes(value) ? (value as EmploymentType) : null;
}

export function employmentLabel(value: string | null | undefined) {
  return EMPLOYMENT_LABELS[parseEmploymentType(value) ?? "intern"];
}

export const POSITION_TABS = ["form", "scoring", "applicants"] as const;
export type PositionTab = (typeof POSITION_TABS)[number];

export function positionTab(value: string | null | undefined): PositionTab {
  if (value === "scoring" || value === "applicants" || value === "form") return value;
  return "form";
}
