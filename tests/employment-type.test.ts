import { describe, expect, it } from "vitest";

import { applicationsForPosition, matchingPosition } from "@/lib/applicants-filter";
import { employmentLabel, parseEmploymentType, positionTab } from "@/lib/employment-type";

describe("employment type", () => {
  it("labels the four position types", () => {
    expect(employmentLabel("intern")).toBe("Intern");
    expect(employmentLabel("full_time")).toBe("Full Time");
    expect(employmentLabel("part_time")).toBe("Part Time");
    expect(employmentLabel("contract")).toBe("Contract");
    expect(employmentLabel(null)).toBe("Intern");
    expect(parseEmploymentType("seasonal")).toBeNull();
  });

  it("filters the applicant list by position slug and ignores an unknown one", () => {
    const positions = [
      { slug: "software-factory-intern", title: "Software Factory Intern" },
      { slug: "consulting-intern", title: "Consulting Intern" },
    ];
    const rows = [
      { positionSlug: "software-factory-intern", name: "Ada" },
      { positionSlug: "consulting-intern", name: "Grace" },
    ];
    expect(matchingPosition(positions, undefined)).toBeNull();
    expect(matchingPosition(positions, "missing")).toBeNull();
    expect(matchingPosition(positions, "consulting-intern")?.title).toBe("Consulting Intern");
    expect(applicationsForPosition(rows, null).map((row) => row.name)).toEqual(["Ada", "Grace"]);
    expect(applicationsForPosition(rows, "consulting-intern").map((row) => row.name)).toEqual(["Grace"]);
    expect(applicationsForPosition(rows, "missing")).toEqual([]);
  });

  it("keeps an unknown position tab on Form Controls", () => {
    expect(positionTab(undefined)).toBe("form");
    expect(positionTab("nope")).toBe("form");
    expect(positionTab("scoring")).toBe("scoring");
    expect(positionTab("applicants")).toBe("applicants");
  });
});
