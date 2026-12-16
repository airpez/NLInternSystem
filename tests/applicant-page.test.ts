import { describe, expect, it } from "vitest";

import { emailCopyText, gmailComposeLink } from "@/lib/gmail-compose";
import { scoreHighlights } from "@/lib/score-highlights";
import { nextPipelineStep } from "@/lib/stage-next";
import { decisionButton, whatToDo } from "@/lib/what-to-do";
import { workLinksFrom } from "@/lib/work-links";
import type { FactorScore } from "@/lib/rubric-score";

function factor(name: string, points: number, max: number, line: string): FactorScore {
  const choice = { points, label: name, levelId: "x", evidence: line, reason: line };
  return {
    key: name,
    name,
    style: "pick_one",
    maxPoints: max,
    why: "",
    auto: null,
    ai: choice,
    reviewer: null,
    applied: choice,
    manual: false,
  };
}

describe("applicant page helpers", () => {
  it("names the next pipeline step and hides it after a final stage", () => {
    expect(nextPipelineStep("screening")?.label).toBe("Communication sent");
    expect(nextPipelineStep("new")?.label).toBe("Screening");
    expect(nextPipelineStep("offer")?.label).toBe("Hired");
    expect(nextPipelineStep("hired")).toBeNull();
    expect(nextPipelineStep("declined")).toBeNull();
    expect(nextPipelineStep("rejected")).toBeNull();
    expect(nextPipelineStep("withdrawn")).toBeNull();
    expect(nextPipelineStep("on_hold")).toBeNull();
  });

  it("gives New and Screening the same review decision", () => {
    expect(whatToDo("new").headline).toBe("Review and decide");
    expect(whatToDo("screening").buttons.map((button) => button.label)).toEqual(["Email invitation to meet", "Reject"]);
    expect(decisionButton("new", "reject")?.toStageKey).toBe("rejected");
    expect(decisionButton("new", "reject")?.offerDeclineEmail).toBe(true);
    expect(whatToDo("task_sent").buttons.map((button) => button.toStageKey)).toEqual(["interview", "withdrawn"]);
    expect(whatToDo("interview").buttons.map((button) => button.label)).toEqual(["Move to offer", "Decline"]);
    expect(whatToDo("offer").buttons.map((button) => button.toStageKey)).toEqual(["hired", "declined"]);
    expect(whatToDo("hired").terminal).toBe(true);
    expect(whatToDo("rejected").buttons).toEqual([]);
    expect(decisionButton("interview", "invite")).toBeNull();
  });

  it("keeps a short Gmail URL and falls back when the body is huge", () => {
    const short = gmailComposeLink({
      ownerEmail: "ada@nextlayer.us",
      to: "person@example.com",
      subject: "A short call",
      body: "Hi there",
    });
    expect(short.kind).toBe("gmail");
    expect(short.href).toContain("authuser=ada%40nextlayer.us");
    expect(short.href.length).toBeLessThanOrEqual(2000);
    const long = gmailComposeLink({ to: "person@example.com", subject: "Hi", body: "x".repeat(4000) });
    expect(long.kind).toBe("mailto");
    expect(long.href.startsWith("mailto:")).toBe(true);
    expect(emailCopyText("Subject", "Body")).toBe("Subject\n\nBody");
  });

  it("picks the strongest factors and the largest gap", () => {
    const highlights = scoreHighlights([
      factor("Hands-on", 30, 30, "Shipped both."),
      factor("Stack", 3, 15, "Only Docker."),
      factor("Stage", 10, 10, "Finishes this year."),
      factor("Auth", 0, 10, "Not stated."),
    ]);
    expect(highlights.strengths.map((line) => line.name)).toEqual(["Hands-on", "Stage", "Stack"]);
    expect(highlights.biggest?.name).toBe("Stack");
    expect(highlights.biggest?.gap).toBe(12);
  });

  it("collects work links from profile fields, answers, and resume text", () => {
    const links = workLinksFrom({
      githubUrl: "https://github.com/ada/work",
      linkedinUrl: "https://www.linkedin.com/in/ada",
      portfolioUrl: "https://ada.example",
      answers: { site: "See https://ada.vercel.app/demo and https://github.com/ada/work" },
      materials: "Deployed at https://notes.netlify.app/.",
    });
    expect(links.map((link) => link.label)).toEqual(["GitHub", "LinkedIn", "Portfolio", "Project", "Project"]);
    expect(links.filter((link) => link.href.includes("github.com"))).toHaveLength(1);
  });
});
