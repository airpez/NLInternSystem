import { describe, expect, it } from "vitest";

import { ownerFilterOptions } from "@/lib/owners";

describe("owner filter options", () => {
  it("lists every active admin, including people who own nobody", () => {
    expect(ownerFilterOptions(["Lee Corning", "David Pezzoli", "Lee Corning", "Jeremy Schurke"])).toEqual([
      "Unassigned",
      "David Pezzoli",
      "Jeremy Schurke",
      "Lee Corning",
    ]);
  });
});
