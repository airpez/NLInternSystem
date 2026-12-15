export type HardFilter = {
  type: "us_based";
  equals?: boolean;
};

export type ScoringConfig = {
  hard_filters?: HardFilter[];
  auto_weight?: number;
  reviewer_weight?: number;
  field_rules?: unknown[];
  keyword_rules?: unknown[];
};

export type RequirementResult = {
  meets: boolean;
  reasons: string[];
};

const DEFAULT_FILTERS: HardFilter[] = [{ type: "us_based", equals: true }];

/**
 * Hard filters only flag applicants. They never delete, hide, or reject anyone.
 * An empty scoring_config uses the default US-based filter. The settings UI is later.
 */
export function evaluateRequirements(input: {
  usBased: boolean | null;
  config: ScoringConfig | null | undefined;
}): RequirementResult {
  const configured = input.config?.hard_filters;
  const filters = configured ?? DEFAULT_FILTERS;
  const reasons: string[] = [];

  for (const filter of filters) {
    if (filter.type !== "us_based") continue;
    const expected = filter.equals ?? true;
    if (input.usBased === expected) continue;
    reasons.push(
      input.usBased === false ? "Not based in the US" : "US-based status is unknown",
    );
  }

  return { meets: reasons.length === 0, reasons };
}
