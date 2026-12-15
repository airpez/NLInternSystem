"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { saveRuleAction } from "@/server/email-actions";

const EVENTS = [
  { value: "form_submitted", label: "Form submitted" },
  { value: "stage_entered", label: "Stage entered" },
  { value: "manual", label: "Manual" },
] as const;

export function EmailRuleForm({
  templateId,
  rule,
  stages,
  tracks,
}: {
  templateId: string;
  rule?: { id: string; event: string; stageId: string | null; trackSlug: string | null };
  stages: { id: string; label: string }[];
  tracks: { slug: string; name: string }[];
}) {
  const [event, setEvent] = useState(rule?.event ?? "form_submitted");
  return (
    <form action={saveRuleAction} className="mt-2 grid gap-2 md:grid-cols-4">
      {rule ? <input name="id" type="hidden" value={rule.id} /> : null}
      <input name="templateId" type="hidden" value={templateId} />
      <select
        className="h-9 rounded-md border border-border bg-white px-2 text-sm"
        name="event"
        value={event}
        onChange={(item) => setEvent(item.target.value)}
      >
        {EVENTS.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      {event === "stage_entered" ? (
        <select className="h-9 rounded-md border border-border bg-white px-2 text-sm" name="stageId" defaultValue={rule?.stageId ?? ""} required>
          <option value="">Stage</option>
          {stages.map((stage) => (
            <option key={stage.id} value={stage.id}>
              {stage.label}
            </option>
          ))}
        </select>
      ) : (
        <input name="stageId" type="hidden" value="" />
      )}
      <select className="h-9 rounded-md border border-border bg-white px-2 text-sm" name="trackSlug" defaultValue={rule?.trackSlug ?? ""}>
        <option value="">Any track</option>
        {tracks.map((track) => (
          <option key={track.slug} value={track.slug}>
            {track.name}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline">
        {rule ? "Save rule" : "Add rule"}
      </Button>
    </form>
  );
}
