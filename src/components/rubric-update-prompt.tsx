"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function RubricUpdatePrompt({
  slug,
  added,
  changed,
  removed,
  lostFactors,
  hasRubric,
}: {
  slug: string;
  added: string[];
  changed: string[];
  removed: string[];
  lostFactors: string[];
  hasRubric: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const scoringHref = `/positions/${slug}?tab=scoring`;

  function dismiss() {
    setOpen(false);
    router.replace(`/positions/${slug}?tab=form`);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : dismiss())}>
      <DialogContent>
        <DialogTitle>Update the scoring rubric?</DialogTitle>
        <DialogDescription>
          {sentence(added, changed, removed, lostFactors)} Factors mapped to these questions may need updating. This does not score anyone or change a stage.
        </DialogDescription>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={dismiss}>
            Not now
          </Button>
          <Button type="button" onClick={() => router.push(scoringHref)}>
            {hasRubric ? "Open Scoring Rubric" : "Set up scoring"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function sentence(added: string[], changed: string[], removed: string[], lostFactors: string[]) {
  const parts: string[] = [];
  if (added.length) parts.push(`New: ${added.join(", ")}.`);
  if (changed.length) parts.push(`Changed: ${changed.join(", ")}.`);
  if (removed.length) parts.push(`Removed: ${removed.join(", ")}.`);
  if (lostFactors.length) parts.push(`${lostFactors.join(", ")} lost a mapping.`);
  return parts.join(" ");
}
