"use client";

import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { recordInvitationAction } from "@/server/invite-actions";
import { acceptAiAction, scoreOneAction } from "@/server/rubric-actions";

export function ApplicantActions({
  applicationId,
  rubricId,
  scored,
  aiConfigured,
  invite,
}: {
  applicationId: string;
  rubricId: string | null;
  scored: boolean;
  aiConfigured: boolean;
  invite: { href: string; copyText: string; hint: string } | null;
}) {
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);

  function sendEmail() {
    if (!invite) return;
    window.open(invite.href, "_blank", "noopener,noreferrer");
    setOpened(true);
    start(async () => {
      await recordInvitationAction(applicationId);
    });
  }

  async function copyEmail() {
    if (!invite) return;
    await navigator.clipboard.writeText(invite.copyText);
    setCopied(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-col gap-1">
        <Button
          className="rounded-full bg-accent px-4 text-accent-foreground hover:bg-[#1a5560]"
          disabled={!invite || pending}
          title={invite ? invite.hint : "No email action for this stage"}
          type="button"
          onClick={sendEmail}
        >
          Send email
        </Button>
        <span className="px-1 text-xs text-muted">{invite ? invite.hint : "No action for this stage"}</span>
      </div>
      {invite ? (
        <button className="text-xs text-muted underline" type="button" onClick={() => void copyEmail()}>
          {copied ? "Copied" : "Copy email"}
        </button>
      ) : null}
      {opened ? <span className="text-xs text-muted">Opened in a new tab. Stage moves to Communication sent.</span> : null}
      {rubricId && aiConfigured ? (
        <form action={scoreOneAction}>
          <input name="applicationId" type="hidden" value={applicationId} />
          <input name="rubricId" type="hidden" value={rubricId} />
          <ScoreButton scored={scored} />
        </form>
      ) : null}
      {rubricId && scored ? (
        <form action={acceptAiAction}>
          <input name="applicationId" type="hidden" value={applicationId} />
          <input name="rubricId" type="hidden" value={rubricId} />
          <Button className="rounded-full" type="submit" variant="ghost">
            Accept all
          </Button>
        </form>
      ) : null}
    </div>
  );
}

function ScoreButton({ scored }: { scored: boolean }) {
  const status = useFormStatus();
  return (
    <Button
      className="rounded-full bg-[#3d4f9f] px-4 text-white hover:bg-[#2c3b78]"
      disabled={status.pending}
      type="submit"
    >
      {status.pending ? "Scoring…" : scored ? "Re-score" : "Score the applicant"}
    </Button>
  );
}
