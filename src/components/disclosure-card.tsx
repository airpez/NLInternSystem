"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export function DisclosureCard({
  title,
  preview,
  children,
  aside,
}: {
  title: string;
  preview: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-xl border border-border bg-card">
      <div className="flex items-start gap-2 px-4 pt-4">
        <CollapsibleTrigger className="mt-0.5 shrink-0 rounded-md text-muted hover:text-foreground" aria-label={`${open ? "Collapse" : "Expand"} ${title}`}>
          <ChevronRight className={`size-4 transition-transform ${open ? "rotate-90" : ""}`} />
        </CollapsibleTrigger>
        <div className="min-w-0 flex-1 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button className="font-semibold" type="button" onClick={() => setOpen((value) => !value)}>
              {title}
            </button>
            {aside}
          </div>
          <div
            className="mt-3"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a, button")) return;
              setOpen((value) => !value);
            }}
          >
            {preview}
          </div>
          <CollapsibleContent className="pt-4">{children}</CollapsibleContent>
        </div>
      </div>
    </Collapsible>
  );
}
