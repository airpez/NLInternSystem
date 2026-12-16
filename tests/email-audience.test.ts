import { describe, expect, it } from "vitest";

import { audienceLabel, parseEmailAudience } from "@/lib/email";

describe("email audience", () => {
  it("labels internal mail and applicant mail", () => {
    expect(audienceLabel("internal")).toBe("Internal");
    expect(audienceLabel("applicant")).toBe("To applicant");
    expect(parseEmailAudience("internal")).toBe("internal");
    expect(parseEmailAudience("somewhere-else")).toBe("applicant");
    expect(parseEmailAudience(undefined)).toBe("applicant");
  });
});
