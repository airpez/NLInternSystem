import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addTrackAction, renameTrackAction, toggleTrackAction } from "@/server/actions";
import { listTracks } from "@/server/queries";

export default function TracksPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading tracks…</p>}>
      <TracksContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TracksContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const trackList = await listTracks();
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Tracks</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Tracks label a position, such as Consulting or Software factory. Renaming changes the label only. The slug stays put so existing positions keep working. Deactivated tracks stay on old positions and drop out of the new-position list.
        </p>
      </header>
      {params.error === "invalid" ? <p className="text-sm text-warning">Enter a track name.</p> : null}
      {params.error === "exists" ? <p className="text-sm text-warning">A track with that name already exists.</p> : null}
      <Card className="divide-y divide-border">
        {trackList.map((track) => (
          <div key={track.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <form action={renameTrackAction} className="flex min-w-64 flex-1 items-center gap-2">
              <input name="id" type="hidden" value={track.id} />
              <Input name="name" defaultValue={track.name} aria-label={`Name for ${track.name}`} />
              <Button type="submit" variant="outline">
                Rename
              </Button>
            </form>
            <p className="text-xs text-muted">{track.slug}</p>
            <div className="flex items-center gap-2">
              <Badge variant={track.active ? "accent" : "neutral"}>{track.active ? "Active" : "Inactive"}</Badge>
              <form action={toggleTrackAction}>
                <input name="id" type="hidden" value={track.id} />
                <Button type="submit" variant="outline">
                  {track.active ? "Deactivate" : "Activate"}
                </Button>
              </form>
            </div>
          </div>
        ))}
      </Card>
      <form action={addTrackAction} className="flex max-w-md gap-2">
        <Input name="name" placeholder="Track name" required />
        <Button type="submit">Add track</Button>
      </form>
    </div>
  );
}
