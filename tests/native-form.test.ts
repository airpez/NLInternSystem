import { describe, expect, it } from "vitest";

import { allowFormSubmit, defaultInternshipFields, fieldMapFromFields, reassignedSortOrders, uniqueFormFieldKey, validateSubmission } from "@/lib/native-form";

describe("native form", () => {
  it("requires mapped answers and rejects a bad email", () => {
    const fields = defaultInternshipFields();
    const missing = validateSubmission(fields, { name: "Ada" }, false);
    expect(missing.ok).toBe(false);
    expect(missing.errors.join(" ")).toMatch(/Email/);
    const bad = validateSubmission(fields, {
      name: "Ada",
      email: "not-an-email",
      school: "State",
      based_in: "Austin, TX",
      us_based: "yes",
      why: "Because",
    }, false);
    expect(bad.ok).toBe(false);
    const good = validateSubmission(fields, {
      name: "Ada",
      email: "ada@example.com",
      school: "State",
      based_in: "Austin, TX",
      us_based: "yes",
      why: "Because",
    }, false);
    expect(good.ok).toBe(true);
    expect(good.answers.email).toBe("ada@example.com");
    expect(fieldMapFromFields(fields).email).toBe("email");
    expect(fieldMapFromFields(fields).why).toBeUndefined();
  });

  it("keeps form field keys unique", () => {
    expect(uniqueFormFieldKey("Link - Additional", [])).toBe("link_additional");
    expect(uniqueFormFieldKey("Link - Additional", ["link_additional"])).toBe("link_additional_2");
    expect(uniqueFormFieldKey("Link - Additional", ["link_additional", "link_additional_2"])).toBe("link_additional_3");
    expect(uniqueFormFieldKey("!!!", [])).toBe("question");
    expect(uniqueFormFieldKey("!!!", ["question"])).toBe("question_2");
  });

  it("reassigns the same sort numbers when a question is dragged", () => {
    const rows = [
      { id: "name", sortOrder: 10 },
      { id: "email", sortOrder: 20 },
      { id: "school", sortOrder: 30 },
    ];
    expect(reassignedSortOrders(rows, ["email", "name", "school"])).toEqual([
      { id: "email", sortOrder: 10 },
      { id: "name", sortOrder: 20 },
      { id: "school", sortOrder: 30 },
    ]);
    expect(reassignedSortOrders(rows, ["school", "name", "email"])).toEqual([
      { id: "school", sortOrder: 10 },
      { id: "name", sortOrder: 20 },
      { id: "email", sortOrder: 30 },
    ]);
    expect(reassignedSortOrders(rows, ["name", "email"])).toBeNull();
    expect(reassignedSortOrders(rows, ["name", "email", "missing"])).toBeNull();
  });

  it("rate limits a noisy client", () => {
    const key = `test-${Date.now()}`;
    expect(allowFormSubmit(key, 1_000)).toBe(true);
    expect(allowFormSubmit(key, 1_001)).toBe(true);
    expect(allowFormSubmit(key, 1_002)).toBe(true);
    expect(allowFormSubmit(key, 1_003)).toBe(true);
    expect(allowFormSubmit(key, 1_004)).toBe(true);
    expect(allowFormSubmit(key, 1_005)).toBe(false);
  });
});
