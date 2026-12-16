import { describe, expect, it } from "vitest";

import { buildStageTimeline } from "@/lib/stage-timeline";

const history = [
  { type: "stage_change", body: "Stage changed from New to Screening.", createdAt: "2026-08-02T00:00:00.000Z", metadata: { fromStage: "new", toStage: "screening" } },
  { type: "stage_change", body: "Stage changed from Screening to Interview.", createdAt: "2026-08-10T00:00:00.000Z", metadata: { fromStage: "screening", toStage: "interview" } },
];

describe("stage timeline", () => {
  it("marks Interview as current and leaves the decision branches faint", () => {
    const timeline = buildStageTimeline({ stageKey: "interview", history });
    expect(timeline.steps.map((step) => [step.key, step.status, step.date])).toEqual([
      ["new", "complete", null],
      ["screening", "complete", "2026-08-02T00:00:00.000Z"],
      ["task_sent", "complete", null],
      ["interview", "current", "2026-08-10T00:00:00.000Z"],
    ]);
    expect(timeline.branches.map((branch) => [branch.key, branch.status])).toEqual([
      ["offer", "future"],
      ["rejected", "future"],
      ["withdrawn", "future"],
    ]);
    expect(timeline.onHold).toBe(false);
  });

  it("highlights Offer then Hired and dims the other branches", () => {
    const timeline = buildStageTimeline({
      stageKey: "hired",
      history: [
        ...history,
        { type: "stage_change", body: "Stage changed from Interview to Offer.", createdAt: "2026-08-12T00:00:00.000Z", metadata: { toStage: "offer" } },
        { type: "stage_change", body: "Stage changed from Offer to Hired.", createdAt: "2026-08-20T00:00:00.000Z", metadata: { toStage: "hired" } },
      ],
    });
    const offer = timeline.branches[0];
    expect(offer?.status).toBe("complete");
    expect(offer?.date).toBe("2026-08-12T00:00:00.000Z");
    expect(offer?.next.map((step) => [step.key, step.status])).toEqual([
      ["hired", "current"],
      ["declined", "dim"],
    ]);
    expect(timeline.branches[1]?.status).toBe("dim");
    expect(timeline.branches[2]?.status).toBe("dim");
  });

  it("pauses the last process stage while On hold", () => {
    const timeline = buildStageTimeline({
      stageKey: "on_hold",
      history: [
        ...history,
        { type: "stage_change", body: "Stage changed from Interview to On hold.", createdAt: "2026-08-15T00:00:00.000Z", metadata: { fromStage: "interview", toStage: "on_hold" } },
      ],
    });
    expect(timeline.onHold).toBe(true);
    expect(timeline.steps.find((step) => step.key === "interview")).toMatchObject({ status: "current", paused: true });
    expect(timeline.branches.every((branch) => branch.status === "future")).toBe(true);
    expect(timeline.text).toContain("On hold");
  });

  it("reads older activity text when metadata is missing", () => {
    const timeline = buildStageTimeline({
      stageKey: "screening",
      history: [{ type: "stage_change", body: "Stage changed from New to Screening.", createdAt: "2026-01-05T00:00:00.000Z" }],
    });
    expect(timeline.steps[1]).toMatchObject({ status: "current", date: "2026-01-05T00:00:00.000Z" });
  });
});
