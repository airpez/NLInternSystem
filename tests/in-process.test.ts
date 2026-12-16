import { describe, expect, it } from "vitest";

import { defaultNextStep, displayNextStep, isInProcess, isOverdue, sortInProcess } from "@/lib/in-process";

describe("in process", () => {
  it("uses the stage's what-to-do headline, not a saved reminder", () => {
    expect(defaultNextStep("new")).toBe("Review and decide");
    expect(defaultNextStep("screening")).toBe("Review and decide");
    expect(defaultNextStep("task_sent")).toBe("Waiting for their reply");
    expect(defaultNextStep("interview")).toBe("Decide after the interview");
    expect(defaultNextStep("offer")).toBe("Waiting on their answer");
    expect(defaultNextStep("on_hold")).toBe("On hold");
    expect(displayNextStep("new")).toBe("Review and decide");
    expect(displayNextStep("hired")).toBe("No action needed");
  });

  it("includes screening through offer, including non-US applicants, and leaves the other stages out", () => {
    expect(isInProcess({ stageKey: "screening" })).toBe(true);
    expect(isInProcess({ stageKey: "task_sent" })).toBe(true);
    expect(isInProcess({ stageKey: "interview" })).toBe(true);
    expect(isInProcess({ stageKey: "offer" })).toBe(true);
    expect(isInProcess({ stageKey: "new" })).toBe(false);
    expect(isInProcess({ stageKey: "on_hold" })).toBe(false);
    expect(isInProcess({ stageKey: "hired" })).toBe(false);
    expect(isInProcess({ stageKey: "rejected" })).toBe(false);
    expect(isInProcess({ stageKey: "withdrawn" })).toBe(false);
    expect(isInProcess({ stageKey: "declined" })).toBe(false);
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
