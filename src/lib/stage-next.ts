import { STAGE_LABELS } from "@/lib/stage-timeline";

export const PIPELINE = ["new", "screening", "task_sent", "interview", "offer", "hired"] as const;

export const FINAL_STAGE_KEYS = ["hired", "declined", "rejected", "withdrawn"] as const;

export type StageAction = {
  label: string;
  hint: string;
  toStageKey: "task_sent";
  templateKey: "invitation_to_meet";
};

const INVITE: StageAction = {
  label: "Email invitation to meet",
  hint: "Invitation to meet",
  toStageKey: "task_sent",
  templateKey: "invitation_to_meet",
};

/** Only New and Screening have an action. Other stages can be added here later. */
export const STAGE_ACTIONS: Partial<Record<string, StageAction>> = {
  new: INVITE,
  screening: INVITE,
};

export const INVITATION_SUBJECT = "A short call about {{position_title}}";

export const INVITATION_BODY = `Hi {{first_name}},

I would like to set up a short call to talk about the {{position_title}} role. Reply with a couple of times that work for you.

{{owner_name}}`;

export function stageActionFor(stageKey: string): StageAction | null {
  return STAGE_ACTIONS[stageKey] ?? null;
}

export function nextPipelineStep(stageKey: string): { key: string; label: string } | null {
  if ((FINAL_STAGE_KEYS as readonly string[]).includes(stageKey)) return null;
  const index = (PIPELINE as readonly string[]).indexOf(stageKey);
  if (index < 0 || index >= PIPELINE.length - 1) return null;
  const key = PIPELINE[index + 1];
  return { key, label: STAGE_LABELS[key] ?? key };
}
