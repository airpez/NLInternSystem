"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { flexRender } from "@tanstack/react-table";
import {
  getCoreRowModel,
  getFilteredRowModel,
  useLegacyTable,
  type LegacyColumnDef,
  type LegacyRow,
} from "@tanstack/react-table/legacy";
import type { ColumnFiltersState, SortingState } from "@tanstack/table-core";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ownerFilterOptions } from "@/lib/owners";
import { compareListScore, scoreButtonReason } from "@/lib/list-score";
import { compareScoreOrder } from "@/lib/rubric-score";
import { ScoreCell } from "@/components/score-ai-button";
import type { ApplicantTableRow } from "@/server/queries";
import { assignOwnersAction } from "@/server/actions";
import { isNewThisWeek } from "@/lib/dashboard";
import { displayNextStep } from "@/lib/in-process";
import { formatWhen, locationFlag, locationLabel, requirementText, requirementVariant, usBasedPresentation } from "@/lib/utils";

type TableRow = ApplicantTableRow & {
  location: string;
  usLabel: string;
  ownerFilter: string;
  meetsLabel: string;
};

export function ApplicantsTable({
  rows,
  showPosition,
  admins,
  variant = "full",
  positions = [],
  positionSlug = "",
  aiConfigured = false,
  aiReason = "The XAI API key is not set.",
  score = "",
  week = false,
}: {
  rows: ApplicantTableRow[];
  showPosition: boolean;
  admins: { id: string; name: string }[];
  variant?: "full" | "position";
  positions?: { slug: string; title: string }[];
  positionSlug?: string;
  aiConfigured?: boolean;
  aiReason?: string;
  score?: "" | "high" | "needs";
  week?: boolean;
}) {
  const data = useMemo<TableRow[]>(
    () =>
      rows
        .filter((row) => {
          if (score === "high" && !row.meetsHighScore) return false;
          if (score === "needs" && row.scoreKind !== "needs_scoring") return false;
          if (week && !isNewThisWeek(new Date(row.createdAt))) return false;
          return true;
        })
        .map((row) => ({
        ...row,
        location: locationLabel(row.city, row.state, row.basedIn),
        usLabel: usBasedPresentation(row.usBased).label,
        ownerFilter: row.owner ?? "Unassigned",
        meetsLabel: row.meetsRequirements ? "Meets requirements" : "Doesn't meet requirements",
      })),
    [rows, score, week],
  );
  const router = useRouter();
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [sorting, setSorting] = useState<SortingState>([{ id: "lastActivityAt", desc: true }]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);

  const columns = useMemo<LegacyColumnDef<TableRow>[]>(() => {
    const nameColumn: LegacyColumnDef<TableRow> = {
      accessorKey: "name",
      header: "Name",
      cell: ({ row }) => (
        <div>
          <Link className="font-medium underline-offset-2 hover:underline" href={`/applications/${row.original.applicationId}`}>
            {row.original.name}
          </Link>
          <p className="text-xs text-muted">{row.original.email ?? "No email"}</p>
          {row.original.meetsRequirements ? null : (
            <Badge className="mt-1" title={row.original.reasons.join("; ")} variant={requirementVariant(row.original.reasons)}>
              {requirementText(row.original.reasons)}
            </Badge>
          )}
        </div>
      ),
    };
    const scoreColumn: LegacyColumnDef<TableRow> = {
      accessorKey: "scoreSort",
      header: "Score",
      cell: ({ row }) => (
        <ScoreCell
          applicationId={row.original.applicationId}
          enabled={aiConfigured && Boolean(row.original.rubricId)}
          aiSuggested={row.original.aiSuggested}
          kind={row.original.scoreKind}
          missing={row.original.missingFactors}
          reason={scoreButtonReason(aiConfigured, Boolean(row.original.rubricId), aiReason)}
          rubricId={row.original.rubricId}
          text={row.original.scoreText}
        />
      ),
    };
    if (variant === "position") {
      return [
        nameColumn,
        { accessorKey: "stage", header: "Stage", filterFn: exactFilter },
        { accessorKey: "ownerFilter", header: "Owner", filterFn: exactFilter },
        scoreColumn,
        { accessorKey: "appliedDate", header: "Applied", cell: ({ getValue }) => formatWhen(getValue<string | null>()) },
      ];
    }
    const locationColumn: LegacyColumnDef<TableRow> = {
      accessorKey: "location",
      header: "Location",
      cell: ({ row }) => {
        const flag = locationFlag(row.original.usBased);
        return (
          <div className="flex flex-wrap items-center gap-1">
            <span>{row.original.location || "—"}</span>
            {flag ? (
              <Badge variant={flag.variant} aria-label={flag.label}>
                {flag.label}
              </Badge>
            ) : null}
          </div>
        );
      },
    };
    const base: LegacyColumnDef<TableRow>[] = [
      nameColumn,
      ...(showPosition
        ? [
            {
              accessorKey: "positionTitle",
              header: "Position",
              cell: ({ row }) => (
                <Link className="hover:underline" href={`/positions/${row.original.positionSlug}`}>
                  {row.original.positionTitle}
                </Link>
              ),
            } satisfies LegacyColumnDef<TableRow>,
          ]
        : []),
      scoreColumn,
      { accessorKey: "stage", header: "Stage", filterFn: exactFilter },
      {
        id: "nextStep",
        header: "Next step",
        accessorFn: (row) => displayNextStep(row.stageKey),
        cell: ({ row }) => (
          <div>
            <p>{displayNextStep(row.original.stageKey)}</p>
            {row.original.nextStep?.trim() || row.original.nextStepDue ? (
              <p className="text-xs text-muted">{[row.original.nextStep?.trim(), row.original.nextStepDue].filter(Boolean).join(" · ")}</p>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: "lastActivityAt",
        header: "Last activity",
        cell: ({ getValue }) => formatWhen(getValue<string>()),
      },
      { accessorKey: "ownerFilter", header: "Owner", filterFn: exactFilter },
      locationColumn,
      { accessorKey: "school", header: "School", cell: ({ getValue }) => getValue<string | null>() || "—" },
      { accessorKey: "daysInStage", header: "Days in stage" },
      { accessorKey: "usLabel", header: "US-based", filterFn: exactFilter },
      { accessorKey: "meetsLabel", header: "Requirements", filterFn: exactFilter },
    ];
    return base;
  }, [aiConfigured, aiReason, showPosition, variant]);

  const table = useLegacyTable({
    data,
    columns,
    state: { sorting, globalFilter, columnFilters },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: (row, _columnId, filterValue) => {
      const haystack = [row.original.name, row.original.email, row.original.school, row.original.location]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(String(filterValue).toLowerCase());
    },
    manualSorting: true,
  });

  const visibleRows = sortWithRequirementsLast(table.getFilteredRowModel().rows, sorting);
  const visibleIds = new Set(visibleRows.map((row) => row.original.applicationId));
  const selectedIds = Object.entries(selected)
    .filter(([id, on]) => on && visibleIds.has(id))
    .map(([id]) => id);
  const stages = unique(data.map((row) => row.stage));
  const owners = ownerFilterOptions(admins.map((admin) => admin.name));

  function setFilter(id: string, value: string) {
    setColumnFilters((current) => {
      const next = current.filter((filter) => filter.id !== id);
      if (value) next.push({ id, value });
      return next;
    });
  }

  function filterValue(id: string) {
    const found = columnFilters.find((filter) => filter.id === id);
    return typeof found?.value === "string" ? found.value : "";
  }

  function pushList(next: { score?: string; week?: boolean }) {
    const params = new URLSearchParams();
    if (positionSlug) params.set("position", positionSlug);
    const scoreValue = next.score ?? score;
    const weekValue = next.week ?? week;
    if (scoreValue) params.set("score", scoreValue);
    if (weekValue) params.set("week", "1");
    const query = params.toString();
    router.push(query ? `/applicants?${query}` : "/applicants");
  }

  return (
    <div className="space-y-3">
      <div className={`grid gap-2 ${variant === "position" ? "md:grid-cols-3" : "md:grid-cols-3 xl:grid-cols-6"}`}>
        <Input
          aria-label="Search applicants"
          placeholder="Search name, email, or school"
          value={globalFilter}
          onChange={(event) => setGlobalFilter(event.target.value)}
        />
        {variant === "position" ? null : (
          <select
            aria-label="Position"
            className="h-9 rounded-md border border-border bg-white px-3 text-sm"
            value={positionSlug}
            onChange={(event) => {
              const slug = event.target.value;
              const params = new URLSearchParams();
              if (slug) params.set("position", slug);
              if (score) params.set("score", score);
              if (week) params.set("week", "1");
              const query = params.toString();
              router.push(query ? `/applicants?${query}` : "/applicants");
            }}
          >
            <option value="">All positions</option>
            {positions.map((position) => (
              <option key={position.slug} value={position.slug}>
                {position.title}
              </option>
            ))}
          </select>
        )}
        <Select label="Stage" value={filterValue("stage")} onChange={(value) => setFilter("stage", value)} options={stages} />
        <Select label="Owner" value={filterValue("ownerFilter")} onChange={(value) => setFilter("ownerFilter", value)} options={owners} />
        {variant === "position" ? null : (
          <Select label="US-based" value={filterValue("usLabel")} onChange={(value) => setFilter("usLabel", value)} options={["Yes", "No", "Unknown"]} />
        )}
        {variant === "position" ? null : (
          <Select
            label="Requirements"
            value={filterValue("meetsLabel")}
            onChange={(value) => setFilter("meetsLabel", value)}
            options={["Meets requirements", "Doesn't meet requirements"]}
          />
        )}
        {variant === "position" ? null : (
          <Select
            label="Score"
            value={score === "high" ? "High score" : score === "needs" ? "Needs scoring" : ""}
            onChange={(value) => pushList({ score: value === "High score" ? "high" : value === "Needs scoring" ? "needs" : "" })}
            options={["High score", "Needs scoring"]}
          />
        )}
        {variant === "position" ? null : (
          <Select
            label="Arrived"
            value={week ? "This week" : ""}
            onChange={(value) => pushList({ week: value === "This week" })}
            options={["This week"]}
          />
        )}
      </div>
      <form action={assignOwnersAction} className="flex flex-wrap items-center gap-2">
        {selectedIds.map((id) => (
          <input key={id} type="hidden" name="applicationId" value={id} />
        ))}
        <select name="ownerId" aria-label="Bulk owner" className="h-9 rounded-md border border-border bg-white px-3 text-sm">
          <option value="">Choose an owner</option>
          {admins.map((admin) => (
            <option key={admin.id} value={admin.id}>
              {admin.name}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Assign owner to selected
        </Button>
        <p className="text-sm text-muted">{selectedIds.length} selected</p>
      </form>
      <p className="text-sm text-muted">
        {visibleRows.length} shown. Applicants who don&apos;t meet requirements stay at the bottom and are never hidden.
      </p>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className={`w-full border-collapse text-left text-sm ${variant === "position" ? "min-w-[760px]" : "min-w-[1100px]"}`}>
          <thead className="bg-[#f7f3ea] text-xs tracking-wide text-muted uppercase">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                <th className="px-3 py-2" />
                {group.headers
                  .filter((header) => !HIDDEN_COLUMNS.has(header.column.id))
                  .map((header) => {
                    const sorted = sorting.find((item) => item.id === header.column.id);
                    return (
                      <th key={header.id} className="px-3 py-2 font-medium">
                        <button
                          className="inline-flex items-center gap-1"
                          type="button"
                          onClick={() =>
                            setSorting((current) => {
                              const existing = current.find((item) => item.id === header.column.id);
                              const firstDesc = header.column.id === "scoreSort";
                            return [{ id: header.column.id, desc: existing ? !existing.desc : firstDesc }];
                            })
                          }
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <span aria-hidden>{sorted ? (sorted.desc ? "↓" : "↑") : ""}</span>
                        </button>
                      </th>
                    );
                  })}
              </tr>
            ))}
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td className="px-3 py-8 text-muted" colSpan={columns.length + 1}>
                  No applicants match these filters.
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => (
                <tr
                  key={row.id}
                  className={`border-t border-border ${row.original.meetsRequirements ? "" : "bg-[#fbf6ee]"}`}
                >
                  <td className="px-3 py-3 align-top">
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.original.name}`}
                      checked={Boolean(selected[row.original.applicationId])}
                      onChange={(event) => {
                        const applicationId = row.original.applicationId;
                        setSelected((current) => ({ ...current, [applicationId]: event.target.checked }));
                      }}
                    />
                  </td>
                  {row
                    .getVisibleCells()
                    .filter((cell) => !HIDDEN_COLUMNS.has(cell.column.id))
                    .map((cell) => (
                      <td key={cell.id} className="px-3 py-3 align-top">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const HIDDEN_COLUMNS = new Set(["meetsLabel", "usLabel"]);

function exactFilter(row: LegacyRow<TableRow>, columnId: string, value: unknown) {
  return String(row.getValue(columnId) ?? "") === String(value ?? "");
}

function sortWithRequirementsLast(rows: LegacyRow<TableRow>[], sorting: SortingState) {
  const sorted = [...rows].sort((a, b) => {
    if (a.original.meetsRequirements !== b.original.meetsRequirements) {
      return a.original.meetsRequirements ? -1 : 1;
    }
    for (const sort of sorting) {
      if (sort.id === "scoreSort") {
        const left = a.original.scoreSort;
        const right = b.original.scoreSort;
        const compared = compareListScore(left, right, sort.desc);
        if (compared !== 0) return compared;
        const tied = compareScoreOrder(
          { total: left, tieBreak: a.original.tieBreak },
          { total: right, tieBreak: b.original.tieBreak },
        );
        if (tied !== 0) return tied;
        continue;
      }
      const compared = compareValues(a.getValue(sort.id), b.getValue(sort.id));
      if (compared !== 0) return sort.desc ? -compared : compared;
    }
    return 0;
  });
  return sorted;
}

function compareValues(a: unknown, b: unknown) {
  if (a == null && b == null) return 0;
  if (a == null || a === "") return 1;
  if (b == null || b === "") return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  const aNumber = typeof a === "string" && a !== "" && !Number.isNaN(Number(a)) ? Number(a) : null;
  const bNumber = typeof b === "string" && b !== "" && !Number.isNaN(Number(b)) ? Number(b) : null;
  if (aNumber !== null && bNumber !== null) return aNumber - bNumber;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

function unique(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <select
      aria-label={label}
      className="h-9 rounded-md border border-border bg-white px-3 text-sm"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}
