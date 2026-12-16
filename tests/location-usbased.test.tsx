import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Badge } from "@/components/ui/badge";
import { mapCsvRows, suggestField } from "@/lib/csv";
import { resolveStoredUsBased } from "@/lib/map-answers";
import { locationFlag, locationLabel, usBasedPresentation } from "@/lib/utils";

const headers = [
  "score",
  "name",
  "school",
  "year_or_grad",
  "major",
  "based_in",
  "us_based",
  "key_skills",
  "notable_work",
  "resume_attached",
  "why_this_score",
  "applied_date",
  "emails",
  "url_1",
  "url_2",
  "url_3",
  "email_text",
  "phone",
];

function badge(value: boolean | null) {
  const view = usBasedPresentation(value);
  return renderToStaticMarkup(
    <Badge variant={view.variant} aria-label={`US-based: ${view.label}`}>
      {view.label}
    </Badge>,
  );
}

describe("location and US-based import", () => {
  it("maps yes, no, unknown, and blank, and fills location from based_in", () => {
    const mapping = Object.fromEntries(headers.map((header) => [header, suggestField(header)]));
    const mapped = mapCsvRows({
      headers,
      rows: [
        ["4", "US Person", "LSU", "2026", "CS", "Baton Rouge, LA", "yes", "", "", "", "", "2026-08-26", "", "", "", "", "", ""],
        ["2", "Asutosh Pradhan", "IIT", "2026", "CS", "Puri, India", "no", "", "", "", "", "2026-08-26", "", "", "", "", "", ""],
        ["3", "Joshua", "State", "2026", "CS", "Somewhere", "unknown", "", "", "", "", "2026-08-27", "", "", "", "", "", ""],
        ["1", "Blank Place", "X", "2026", "CS", "Moon Base", "", "", "", "", "", "2026-08-28", "", "", "", "", "", ""],
      ],
      mapping,
    });
    expect(mapped.map((row) => [row.name, row.usBased, row.city, row.state])).toEqual([
      ["US Person", true, "Baton Rouge", "LA"],
      ["Asutosh Pradhan", false, "Puri", "India"],
      ["Joshua", null, "Somewhere", null],
      ["Blank Place", null, "Moon Base", null],
    ]);
    expect(mapped[2]?.usBasedProvided).toBe("explicit");
    expect(locationLabel(null, null, "Puri, India")).toBe("Puri, India");
    expect(locationLabel("Austin", "TX", "ignored")).toBe("Austin, TX");
  });

  it("lets an explicit unknown clear a stored true", () => {
    expect(resolveStoredUsBased(true, { usBased: null, usBasedProvided: "explicit" })).toBeNull();
    expect(resolveStoredUsBased(true, { usBased: false, usBasedProvided: "explicit" })).toBe(false);
    expect(resolveStoredUsBased(true, { usBased: null, usBasedProvided: "blank" })).toBe(true);
    expect(resolveStoredUsBased(null, { usBased: null, usBasedProvided: "blank" })).toBeNull();
  });

  it("renders Yes, No, and Unknown as distinct badges", () => {
    expect(badge(true)).toContain("Yes");
    expect(badge(false)).toContain("No");
    expect(badge(null)).toContain("Unknown");
    expect(badge(true)).not.toContain(">No<");
    expect(badge(false)).not.toContain(">Yes<");
    expect(badge(null)).not.toContain(">Yes<");
    expect(usBasedPresentation(true).variant).toBe("accent");
    expect(usBasedPresentation(false).variant).toBe("warning");
    expect(usBasedPresentation(null).variant).toBe("neutral");
  });

  it("flags non-US and unknown in the location cell and leaves US-based unmarked", () => {
    expect(locationFlag(true)).toBeNull();
    expect(locationFlag(false)).toEqual({ label: "Non-US", variant: "warning" });
    expect(locationFlag(null)).toEqual({ label: "Unknown", variant: "neutral" });
  });
});
