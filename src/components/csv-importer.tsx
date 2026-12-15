"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { importCsvAction } from "@/server/actions";
import { dedupeApplicants, mapCsvRows, parseCsv, partitionImportRows, suggestField } from "@/lib/csv";
import { PROFILE_FIELDS } from "@/lib/map-answers";

const FIELDS = ["", ...PROFILE_FIELDS];

export function CsvImporter({
  positions,
}: {
  positions: { id: string; title: string; slug: string }[];
}) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [positionId, setPositionId] = useState(positions[0]?.id ?? "");
  const [state, action, pending] = useActionState(importCsvAction, null);
  const parsed = useMemo(() => (text ? parseCsv(text) : { headers: [], rows: [] }), [text]);
  const preview = useMemo(() => {
    if (!parsed.headers.length) return null;
    const rows = mapCsvRows({ headers: parsed.headers, rows: parsed.rows, mapping });
    const checked = partitionImportRows(rows);
    return { ...dedupeApplicants(checked.valid), errors: checked.errors };
  }, [parsed, mapping]);

  return (
    <form
      action={action}
      className="space-y-6"
      onReset={(event) => {
        event.preventDefault();
      }}
    >
      <input name="mapping" type="hidden" value={JSON.stringify(mapping)} />
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">CSV file</span>
          <input
            name="file"
            type="file"
            accept=".csv,text/csv"
            required
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const contents = await file.text();
              const table = parseCsv(contents);
              const next: Record<string, string> = {};
              for (const header of table.headers) next[header] = suggestField(header);
              setMapping(next);
              setText(contents);
              setFileName(file.name);
            }}
          />
          {fileName ? <span className="mt-1 block text-muted">{fileName}</span> : null}
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Default position</span>
          <select
            name="positionId"
            className="h-9 w-full rounded-md border border-border bg-white px-3"
            value={positionId}
            onChange={(event) => {
              setPositionId(event.target.value);
            }}
          >
            <option value="">Use the position_slug column only</option>
            {positions.map((position) => (
              <option key={position.id} value={position.id}>
                {position.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {parsed.headers.length ? (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f7f3ea] text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-3 py-2">CSV column</th>
                <th className="px-3 py-2">Applicant field</th>
                <th className="px-3 py-2">Sample</th>
              </tr>
            </thead>
            <tbody>
              {parsed.headers.map((header) => (
                <tr key={header} className="border-t border-border">
                  <td className="px-3 py-2 font-medium">{header}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Map ${header}`}
                      className="h-8 rounded-md border border-border bg-white px-2"
                      value={mapping[header] ?? ""}
                      onChange={(event) => {
                        setMapping({ ...mapping, [header]: event.target.value });
                      }}
                    >
                      {FIELDS.map((field) => (
                        <option key={field || "ignore"} value={field}>
                          {field || "Ignore"}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-muted">{parsed.rows[0]?.[parsed.headers.indexOf(header)] || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {preview ? (
        <p className="text-sm text-muted">
          {parsed.rows.length} rows, {preview.rows.length} unique applicants
          {preview.duplicateEmails.length ? `, ${preview.duplicateEmails.length} duplicate rows collapsed` : ""}
          {preview.skipped ? `, ${preview.skipped} rows skipped for a missing name` : ""}
          {preview.errors.length ? `, ${preview.errors.length} rows with field errors` : ""}.
        </p>
      ) : null}
      {preview?.errors.length ? (
        <ul className="list-disc pl-5 text-sm text-warning">
          {preview.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}

      <Button disabled={pending || !text} type="submit">
        {pending ? "Importing…" : "Import applicants"}
      </Button>

      {state ? (
        <div className="rounded-xl border border-border bg-card p-4 text-sm">
          <p>
            Created {state.createdApplicants} applicants, updated {state.updatedApplicants}, opened{" "}
            {state.createdApplications} applications, matched {state.matchedApplications} existing applications.
          </p>
          {state.duplicateEmails.length ? (
            <p className="mt-2 text-muted">Collapsed duplicate rows: {state.duplicateEmails.join(", ")}</p>
          ) : null}
          <details className="mt-3" open>
            <summary className="cursor-pointer font-medium">Import {state.debug.id}</summary>
            <div className="mt-3 space-y-2 text-muted">
              <p>
                {state.debug.counts.created} created, {state.debug.counts.updated} updated, {state.debug.counts.skipped}{" "}
                skipped, {state.debug.counts.error} errors. {state.debug.rowCount} rows in {state.debug.durationMs} ms.
              </p>
              {state.debug.ignoredHeaders.length ? (
                <p>Ignored headers: {state.debug.ignoredHeaders.join(", ")}</p>
              ) : null}
              {state.debug.missingFields.length ? (
                <p>Missing template fields: {state.debug.missingFields.join(", ")}</p>
              ) : null}
              {state.debug.errors.length ? (
                <ul className="list-disc pl-5 text-warning">
                  {state.debug.errors.map((error) => (
                    <li key={`${error.row}-${error.field}-${error.reason}`}>
                      Row {error.row}: {error.field} — {error.reason}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No row errors.</p>
              )}
            </div>
          </details>
        </div>
      ) : null}
    </form>
  );
}
