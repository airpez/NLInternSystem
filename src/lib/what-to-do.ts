export type DecisionTone = "primary" | "destructive" | "quiet";

export type DecisionButton = {
  id: string;
  label: string;
  tone: DecisionTone;
  kind: "invite" | "move";
  toStageKey?: string;
  confirmTitle?: string;
  confirmBody?: string;
  offerDeclineEmail?: boolean;
};

export type WhatToDo = {
  todo: string;
  headline: string;
  guidance: string | null;
  buttons: DecisionButton[];
  terminal: boolean;
};

const REVIEW: WhatToDo = {
  todo: "Review and decide",
  headline: "Review and decide",
  guidance: "Read the highlights and their answers, then invite them to meet or reject.",
  terminal: false,
  buttons: [
    { id: "invite", label: "Email invitation to meet", tone: "primary", kind: "invite", toStageKey: "task_sent" },
    {
      id: "reject",
      label: "Reject",
      tone: "destructive",
      kind: "move",
      toStageKey: "rejected",
      confirmTitle: "Reject this applicant?",
      confirmBody: "This sets the stage to Rejected. Nothing is sent unless you open the email.",
      offerDeclineEmail: true,
    },
  ],
};

const WAITING_REPLY: WhatToDo = {
  todo: "Waiting for their reply",
  headline: "Waiting for their reply",
  guidance: "When a meeting is booked, mark it here.",
  terminal: false,
  buttons: [
    { id: "schedule", label: "Mark interview scheduled", tone: "primary", kind: "move", toStageKey: "interview" },
    {
      id: "withdraw",
      label: "Withdrawn",
      tone: "quiet",
      kind: "move",
      toStageKey: "withdrawn",
      confirmTitle: "Mark this applicant as withdrawn?",
      confirmBody: "This sets the stage to Withdrawn.",
    },
  ],
};

const AFTER_INTERVIEW: WhatToDo = {
  todo: "Decide after the interview",
  headline: "Decide after the interview",
  guidance: null,
  terminal: false,
  buttons: [
    { id: "offer", label: "Move to offer", tone: "primary", kind: "move", toStageKey: "offer" },
    {
      id: "decline",
      label: "Decline",
      tone: "destructive",
      kind: "move",
      toStageKey: "rejected",
      confirmTitle: "Decline this applicant?",
      confirmBody: "This sets the stage to Rejected. Nothing is sent unless you open the email.",
      offerDeclineEmail: true,
    },
  ],
};

const WAITING_ANSWER: WhatToDo = {
  todo: "Waiting on their answer",
  headline: "Waiting on their answer",
  guidance: null,
  terminal: false,
  buttons: [
    {
      id: "hired",
      label: "Mark hired",
      tone: "primary",
      kind: "move",
      toStageKey: "hired",
      confirmTitle: "Mark this applicant as hired?",
      confirmBody: "This sets the stage to Hired.",
    },
    {
      id: "offer-declined",
      label: "Mark declined",
      tone: "destructive",
      kind: "move",
      toStageKey: "declined",
      confirmTitle: "Mark this applicant as declined?",
      confirmBody: "This sets the stage to Declined.",
    },
  ],
};

const DONE: WhatToDo = {
  todo: "No action needed",
  headline: "No action needed",
  guidance: null,
  buttons: [],
  terminal: true,
};

const ON_HOLD: WhatToDo = {
  todo: "On hold",
  headline: "On hold",
  guidance: "The stage stays here until you change it.",
  buttons: [],
  terminal: false,
};

const BY_STAGE: Record<string, WhatToDo> = {
  new: REVIEW,
  screening: REVIEW,
  task_sent: WAITING_REPLY,
  interview: AFTER_INTERVIEW,
  offer: WAITING_ANSWER,
  hired: DONE,
  declined: DONE,
  rejected: DONE,
  withdrawn: DONE,
  on_hold: ON_HOLD,
};

export function whatToDo(stageKey: string): WhatToDo {
  return BY_STAGE[stageKey] ?? ON_HOLD;
}

export function decisionButton(stageKey: string, decisionId: string): DecisionButton | null {
  return whatToDo(stageKey).buttons.find((button) => button.id === decisionId) ?? null;
}

export function decisionLog(decisionId: string, adminName: string, emailed: boolean) {
  if (decisionId === "reject" || decisionId === "decline") {
    return emailed ? `Rejected by ${adminName}. Decline email opened in Gmail.` : `Rejected by ${adminName}.`;
  }
  if (decisionId === "schedule") return `Interview marked scheduled by ${adminName}.`;
  if (decisionId === "withdraw") return `Marked withdrawn by ${adminName}.`;
  if (decisionId === "offer") return `Moved to offer by ${adminName}.`;
  if (decisionId === "hired") return `Marked hired by ${adminName}.`;
  if (decisionId === "offer-declined") return `Marked declined by ${adminName}.`;
  return `Stage updated by ${adminName}.`;
}

export const DECLINE_SUBJECT = "Your Next Layer application update";

export const DECLINE_BODY = `Hi {{applicant_name}},

Thank you again for your interest in the {{position_title}} role and for the time you put into your application. After careful review, we don't have a position that fits your background at this time. We appreciate you considering Next Layer.

{{owner_name}}`;
