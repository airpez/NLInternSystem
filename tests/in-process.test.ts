import { describe, expect, it } from "vitest";

import { defaultNextStep, displayNextStep, isInProcess, isOverdue, sortInProcess } from "@/lib/in-process";

describe("in process", () => {
  it("uses the stage default until an override is set", () => {
    expect(defaultNextStep("new")).toBe("Screen application");
    expect(defaultNextStep("screening")).toBe("Send practical task");
    expect(defaultNextStep("task_sent")).toBe("Review task, schedule interview");
    expect(defaultNextStep("interview")).toBe("Make decision");
    expect(defaultNextStep("offer")).toBe("Await response");
    expect(defaultNextStep("on_hold")).toBe("Decide: resume or close");
    expect(displayNextStep("new", null)).toBe("Screen application");
    expect(displayNextStep("new", "  Call them  ")).toBe("Call them");
    expect(displayNextStep("hired", null)).toBe("—");
  });

  it("keeps US applicants in an open stage and leaves everyone else out of this view", () => {
    expect(isInProcess({ meetsRequirements: true, usBased: true, stageKey: "interview" })).toBe(true);
    expect(isInProcess({ meetsRequirements: true, usBased: true, stageKey: "on_hold" })).toBe(true);
    expect(isInProcess({ meetsRequirements: true, usBased: false, stageKey: "new" })).toBe(false);
    expect(isInProcess({ meetsRequirements: true, usBased: null, stageKey: "new" })).toBe(false);
    expect(isInProcess({ meetsRequirements: false, usBased: true, stageKey: "new" })).toBe(false);
    expect(isInProcess({ meetsRequirements: true, usBased: true, stageKey: "hired" })).toBe(false);
    expect(isInProcess({ meetsRequirements: true, usBased: true, stageKey: "rejected" })).toBe(false);
    expect(isInProcess({ meetsRequirements: true, usBased: true, stageKey: "withdrawn" })).toBe(false);
    expect(isInProcess({ meetsRequirements: true, usBased: true, stageKey: "declined" })).toBe(false);
  });

  it("sorts due dates first and flags dates before today in New York", () => {
    expect(isOverdue("2026-01-01", "2026-08-15")).toBe(true);
    expect(isOverdue("2026-08-15", "2026-08-15")).toBe(false);
    expect(isOverdue(null, "2026-08-15")).toBe(false);
    expect(sortInProcess([
      { nextStepDue: null, daysInStage: 1 },
      { nextStepDue: "2026-09-01", daysInStage: 9 },
      { nextStepDue: "2026-08-01", daysInStage: 2 },
      { nextStepDue: null, daysInStage: 4 },
    ]).map((row) => row.nextStepDue ?? row.daysInStage)).toEqual(["2026-08-01", "2026-09-01", 4, 1]);
  });
});
