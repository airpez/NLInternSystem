"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import type { ScoreRowState } from "@/server/rubric-actions";
import { scoreRowWithAiAction } from "@/server/rubric-actions";

export function ScoreCell({
  applicationId,
  rubricId,
  kind,
  text,
  aiSuggested,
  missing,
  enabled,
  reason,
}: {
  applicationId: string;
  rubricId: string | null;
  kind: "scored" | "needs_scoring";
  text: string;
  aiSuggested: boolean;
  missing: number;
  enabled: boolean;
  reason: string;
}) {
  const [state, action] = useActionState(scoreRowWithAiAction, null as ScoreRowState);
  const router = useRouter();
  useEffect(() => {
    if (state?.applicationId === applicationId && state.review) router.refresh();
  }, [applicationId, router, state]);
  return (
    <div className="min-w-36">
      {kind === "needs_scoring" ? (
        <span>{text}</span>
      ) : (
        <span className="inline-flex flex-wrap items-center gap-1">
          <span>{text}</span>
          {aiSuggested ? (
            <Link className="text-xs text-muted underline" href={`/applications/${applicationId}#score`} title="AI-suggested, not yet reviewed">
              AI
            </Link>
          ) : null}
          {missing > 0 ? (
            <span className="text-xs text-warning" title="Counted as 0. A person can set the level on the score card.">
              {missing === 1 ? "1 factor missing" : `${missing} factors missing`}
            </span>
          ) : null}
        </span>
      )}
      <form action={action} className="mt-1">
        <input name="applicationId" type="hidden" value={applicationId} />
        <input name="rubricId" type="hidden" value={rubricId ?? ""} />
        <span title={enabled ? "Suggests levels from the uploaded documents. A reviewer accepts them. The stage does not change." : reason}>
          <RowScoreButton disabled={!enabled} />
        </span>
      </form>
      {state?.applicationId === applicationId && state.error ? <p className="mt-1 text-xs text-warning">{state.error}</p> : null}
    </div>
  );
}

function RowScoreButton({ disabled }: { disabled: boolean }) {
  const status = useFormStatus();
  return (
    <Button disabled={disabled || status.pending} size="sm" type="submit" variant="outline">
      {status.pending ? <span className="inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {status.pending ? "Asking the AI…" : "Score with AI"}
    </Button>
  );
}
