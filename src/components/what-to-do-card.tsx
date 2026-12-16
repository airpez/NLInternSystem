"use client";

import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { DecisionButton, WhatToDo } from "@/lib/what-to-do";
import { applyDecisionAction } from "@/server/decision-actions";
import { recordInvitationAction } from "@/server/invite-actions";
import { acceptAiAction, scoreOneAction } from "@/server/rubric-actions";
import { changeStageAction } from "@/server/actions";

const buttonClass = "h-9 rounded-[4px]";

export function WhatToDoCard({
  applicationId,
  decision,
  reachedOn,
  invite,
  declineEmail,
  copyText,
  rubricId,
  scored,
  aiConfigured,
  stages,
  stageId,
}: {
  applicationId: string;
  decision: WhatToDo;
  reachedOn: string | null;
  invite: { href: string } | null;
  declineEmail: { href: string } | null;
  copyText: string | null;
  rubricId: string | null;
  scored: boolean;
  aiConfigured: boolean;
  stages: { id: string; label: string }[];
  stageId: string;
}) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState<DecisionButton | null>(null);
  const [sendDecline, setSendDecline] = useState(true);
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);

  function openInvite() {
    if (!invite) return;
    window.open(invite.href, "_blank", "noopener,noreferrer");
    start(async () => {
      await recordInvitationAction(applicationId);
    });
  }

  function runMove(button: DecisionButton, emailed: boolean) {
    if (emailed && declineEmail) window.open(declineEmail.href, "_blank", "noopener,noreferrer");
    const data = new FormData();
    data.set("decision", button.id);
    if (emailed) data.set("emailed", "1");
    start(async () => {
      await applyDecisionAction(applicationId, data);
    });
    setConfirming(null);
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="text-lg font-semibold tracking-tight">{decision.headline}</h2>
      {decision.guidance ? <p className="mt-1 max-w-2xl text-sm text-muted">{decision.guidance}</p> : null}
      {decision.terminal ? <p className="mt-2 text-sm text-muted">{reachedOn ? `Reached ${reachedOn}.` : "No date recorded."}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {decision.buttons.map((button) => (
          <Button
            key={button.id}
            className={buttonClass}
            disabled={pending || (button.kind === "invite" && !invite)}
            title={button.kind === "invite" && !invite ? "No email on file" : undefined}
            type="button"
            variant={variantFor(button.tone)}
            onClick={() => {
              if (button.kind === "invite") {
                openInvite();
                return;
              }
              if (button.confirmTitle) {
                setSendDecline(Boolean(declineEmail));
                setConfirming(button);
                return;
              }
              runMove(button, false);
            }}
          >
            {button.label}
          </Button>
        ))}
        <Button className={buttonClass} type="button" variant="ghost" onClick={() => setMore((value) => !value)}>
          More ▾
        </Button>
      </div>
      {more ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button
            className={buttonClass}
            disabled={!copyText}
            type="button"
            variant="ghost"
            onClick={() => {
              if (!copyText) return;
              void navigator.clipboard.writeText(copyText).then(() => setCopied(true));
            }}
          >
            {copied ? "Copied" : "Copy email"}
          </Button>
          {rubricId && aiConfigured ? (
            <form action={scoreOneAction}>
              <input name="applicationId" type="hidden" value={applicationId} />
              <input name="rubricId" type="hidden" value={rubricId} />
              <ScoreButton label={scored ? "Re-score" : "Score the applicant"} />
            </form>
          ) : null}
          {rubricId && scored ? (
            <form action={acceptAiAction}>
              <input name="applicationId" type="hidden" value={applicationId} />
              <input name="rubricId" type="hidden" value={rubricId} />
              <Button className={buttonClass} type="submit" variant="ghost">
                Accept all AI levels
              </Button>
            </form>
          ) : null}
          <form action={changeStageAction.bind(null, applicationId)} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="stage-select">Stage</label>
            <select id="stage-select" name="stageId" defaultValue={stageId} className="h-9 rounded-[4px] border border-border bg-white px-3 text-sm">
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>{stage.label}</option>
              ))}
            </select>
            <Button className={buttonClass} type="submit" variant="outline">
              Change stage manually
            </Button>
          </form>
        </div>
      ) : null}
      <Dialog open={Boolean(confirming)} onOpenChange={(open) => { if (!open) setConfirming(null); }}>
        <DialogContent>
          <DialogTitle>{confirming?.confirmTitle}</DialogTitle>
          <DialogDescription>{confirming?.confirmBody}</DialogDescription>
          {confirming?.offerDeclineEmail ? (
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={sendDecline && Boolean(declineEmail)}
                disabled={!declineEmail || pending}
                onChange={(event) => setSendDecline(event.target.checked)}
              />
              Open decline email in Gmail
            </label>
          ) : null}
          <div className="mt-4 flex justify-end gap-2">
            <Button className={buttonClass} type="button" variant="ghost" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button
              className={buttonClass}
              disabled={pending || !confirming}
              type="button"
              variant={confirming?.tone === "destructive" ? "destructiveOutline" : "default"}
              onClick={() => {
                if (!confirming) return;
                runMove(confirming, Boolean(confirming.offerDeclineEmail && sendDecline && declineEmail));
              }}
            >
              Confirm
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function variantFor(tone: DecisionButton["tone"]) {
  if (tone === "primary") return "default" as const;
  if (tone === "destructive") return "destructiveOutline" as const;
  return "ghost" as const;
}

function ScoreButton({ label }: { label: string }) {
  const status = useFormStatus();
  return (
    <Button className={buttonClass} disabled={status.pending} type="submit" variant="ghost">
      {status.pending ? "Scoring…" : label}
    </Button>
  );
}

export function RescoreButton({
  applicationId,
  rubricId,
  scored,
}: {
  applicationId: string;
  rubricId: string;
  scored: boolean;
}) {
  return (
    <form action={scoreOneAction}>
      <input name="applicationId" type="hidden" value={applicationId} />
      <input name="rubricId" type="hidden" value={rubricId} />
      <ScoreButton label={scored ? "Re-score" : "Score the applicant"} />
    </form>
  );
}
