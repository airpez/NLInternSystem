import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addStageAction, deleteStageAction, moveStageAction, renameStageAction } from "@/server/actions";
import { listStages } from "@/server/queries";

export default function StagesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading stages…</p>}>
      <StagesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function StagesContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const stageList = await listStages();
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Stages</h1>
        <p className="mt-1 text-sm text-muted">New, Screening, Communication sent, Interview, Offer, Hired, Declined, Rejected, Withdrawn, and On hold. Changing a stage is manual.</p>
      </header>
      {params.error === "in-use" ? (
        <p className="text-sm text-warning">That stage still has applications, so it stays.</p>
      ) : null}
      <Card className="divide-y divide-border">
        {stageList.map((stage, index) => (
          <div key={stage.id} className="flex flex-wrap items-center gap-2 p-3">
            <form action={renameStageAction} className="flex min-w-64 flex-1 items-center gap-2">
              <input name="id" type="hidden" value={stage.id} />
              <Input name="label" defaultValue={stage.label} aria-label={`Label for ${stage.label}`} />
              <Button type="submit" variant="outline">
                Rename
              </Button>
            </form>
            <form action={moveStageAction}>
              <input name="id" type="hidden" value={stage.id} />
              <input name="direction" type="hidden" value="up" />
              <Button disabled={index === 0} type="submit" variant="ghost">
                Up
              </Button>
            </form>
            <form action={moveStageAction}>
              <input name="id" type="hidden" value={stage.id} />
              <input name="direction" type="hidden" value="down" />
              <Button disabled={index === stageList.length - 1} type="submit" variant="ghost">
                Down
              </Button>
            </form>
            <form action={deleteStageAction}>
              <input name="id" type="hidden" value={stage.id} />
              <Button disabled={stage.key === "new"} type="submit" variant="ghost">
                Delete
              </Button>
            </form>
          </div>
        ))}
      </Card>
      <form action={addStageAction} className="flex max-w-md gap-2">
        <Input name="label" placeholder="New stage label" required />
        <Button type="submit">Add stage</Button>
      </form>
    </div>
  );
}
