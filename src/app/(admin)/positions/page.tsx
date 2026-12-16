import Link from "next/link";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EMPLOYMENT_LABELS, EMPLOYMENT_TYPES, employmentLabel } from "@/lib/employment-type";
import { trackLabel } from "@/lib/tracks";
import { createPositionAction } from "@/server/actions";
import { listActiveTracks, listPositions } from "@/server/queries";
import { listRubricChoices } from "@/server/rubric-store";

export default function PositionsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading positions…</p>}>
      <PositionsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PositionsContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const [positions, activeTracks, rubricChoices] = await Promise.all([listPositions(), listActiveTracks(), listRubricChoices()]);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Positions</h1>
        <p className="mt-1 text-sm text-muted">Each role keeps its own application form and scoring rubric.</p>
      </header>
      {params.error ? <p className="text-sm text-warning">Enter a title, a slug, and a track.</p> : null}
      <div className="grid gap-4 lg:grid-cols-3">
        {positions.map((position) => (
          <Card key={position.id} className="p-4">
            <p className="text-xs tracking-wide text-muted uppercase">{trackLabel(position.track, position.trackName)}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">
                <Link className="hover:underline" href={`/positions/${position.slug}`}>
                  {position.title}
                </Link>
              </h2>
              <Badge>{employmentLabel(position.employmentType)}</Badge>
            </div>
            <p className="mt-2 text-sm text-muted">
              {position.status} · {position.applicantCount} applications
            </p>
            {position.publicUrl ? (
              <a className="mt-3 inline-block text-sm underline" href={position.publicUrl}>
                Public form
              </a>
            ) : (
              <p className="mt-3 text-sm text-muted">No public form URL yet.</p>
            )}
          </Card>
        ))}
      </div>
      <Card className="p-4">
        <h2 className="font-semibold">New position</h2>
        <form action={createPositionAction} className="mt-3 grid gap-3 md:grid-cols-4">
          <label className="block md:col-span-2">
            <Label>Title</Label>
            <Input name="title" required />
          </label>
          <label className="block">
            <Label>Slug</Label>
            <Input name="slug" placeholder="software-factory-intern" required />
          </label>
          <label className="block">
            <Label>Employment type</Label>
            <select className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm" name="employmentType" defaultValue="intern">
              {EMPLOYMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {EMPLOYMENT_LABELS[type]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <Label>Track</Label>
            <select className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm" name="track" required>
              {activeTracks.length === 0 ? <option value="">No active tracks</option> : null}
              {activeTracks.map((item) => (
                <option key={item.id} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          {rubricChoices.length ? (
            <label className="block md:col-span-2">
              <Label>Copy a rubric</Label>
              <select className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm" name="copyRubricId">
                <option value="">None</option>
                {rubricChoices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.positionTitle} · {choice.title} · v{choice.version} {choice.status}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="md:col-span-4">
            <Button type="submit">Create draft</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
