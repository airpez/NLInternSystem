import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ApplicantsTable } from "@/components/applicants-table";
import { EmploymentTypeField } from "@/components/employment-type-field";
import { FormBuilder } from "@/components/form-builder";
import { FormbricksHelp } from "@/components/formbricks-help";
import { PositionTabs } from "@/components/position-tabs";
import { RubricUpdatePrompt } from "@/components/rubric-update-prompt";
import { ScoringEditor } from "@/components/scoring-editor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { parseEmploymentType, positionTab } from "@/lib/employment-type";
import { trackLabel } from "@/lib/tracks";
import { updateEmploymentTypeAction, updatePositionFormAction } from "@/server/actions";
import { getDb } from "@/db";
import { formFields, forms } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { getPositionBySlug, listActiveAdmins, listApplications } from "@/server/queries";
import { readPositionAlert } from "@/server/position-alert";
import { savePositionAlertAction } from "@/server/position-owner";
import { tierLabel } from "@/lib/rubric-score";
import { scoringAiStatus } from "@/server/scoring-ai";
import { copyRubricAction, createDraftRubricAction } from "@/server/rubric-actions";
import { editableRubric, listPositionRubrics, listRubricChoices, subjectsForPosition } from "@/server/rubric-store";

export const maxDuration = 120;

export default function PositionPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    error?: string;
    saved?: string;
    rescored?: string;
    tab?: string;
    formNotice?: string;
    hasRubric?: string;
    added?: string | string[];
    changed?: string | string[];
    removed?: string | string[];
    lost?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading position…</p>}>
      <PositionContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PositionContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    error?: string;
    saved?: string;
    rescored?: string;
    tab?: string;
    formNotice?: string;
    hasRubric?: string;
    added?: string | string[];
    changed?: string | string[];
    removed?: string | string[];
    lost?: string | string[];
  }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const position = await getPositionBySlug(slug);
  if (!position) notFound();
  const [rows, admins, positionRubrics, rubricChoices, subjects, aiStatus] = await Promise.all([
    listApplications(slug),
    listActiveAdmins(),
    listPositionRubrics(position.id),
    listRubricChoices(),
    subjectsForPosition(position.id),
    scoringAiStatus(),
  ]);
  const rubric = await editableRubric(positionRubrics);
  const alert = await readPositionAlert(position.id);
  const tab = positionTab(query.tab);
  const employmentType = parseEmploymentType(position.employmentType) ?? "intern";
  const db = getDb();
  const [form] = await db.select().from(forms).where(eq(forms.positionId, position.id)).limit(1);
  const fields = form
    ? await db.select().from(formFields).where(eq(formFields.formId, form.id)).orderBy(asc(formFields.sortOrder))
    : [];
  const save = updatePositionFormAction.bind(null, position.id);
  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-muted">
          <Link href="/positions">Positions</Link>
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{position.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">
            {trackLabel(position.track, position.trackName)} · {position.status}
            {position.locationNote ? ` · ${position.locationNote}` : ""}
          </p>
          <EmploymentTypeField
            action={updateEmploymentTypeAction.bind(null, position.id)}
            slug={position.slug}
            tab={tab}
            value={employmentType}
          />
        </div>
      </header>
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Owner and alerts</h2>
        <p className="text-sm text-muted">
          The dashboard counts a high score at this number. Blank means 80. A score never changes the stage or sends email by itself.
        </p>
        {alert.ready ? null : (
          <p className="text-sm text-warning">Owner and alert settings need a database update. They stay unset until then.</p>
        )}
        {query.error === "threshold" ? <p className="text-sm text-warning">Enter a whole number from 1 to 100, or leave it blank.</p> : null}
        {query.error === "alert-columns" ? <p className="text-sm text-warning">Owner and alert settings need a database update. They stay unset until then.</p> : null}
        {query.saved === "alert" ? <p className="text-sm text-muted">Owner and alert saved.</p> : null}
        <form action={savePositionAlertAction.bind(null, position.id)} className="grid gap-3 sm:grid-cols-2">
          <input name="slug" type="hidden" value={position.slug} />
          <label>
            <Label>Owner</Label>
            <select name="ownerId" defaultValue={alert.ownerAdminId ?? ""} className="mt-1 h-9 w-full rounded-md border border-border bg-white px-3 text-sm" disabled={!alert.ready}>
              <option value="">Unassigned</option>
              {admins.map((admin) => (
                <option key={admin.id} value={admin.id}>{admin.name}</option>
              ))}
            </select>
          </label>
          <label>
            <Label>Alert owner when score is at least</Label>
            <Input name="notifyThreshold" type="number" min={1} max={100} defaultValue={alert.notifyThreshold ?? ""} disabled={!alert.ready} aria-label="Alert owner when score is at least" />
          </label>
          <div>
            <Button type="submit" disabled={!alert.ready}>Save owner and alert</Button>
          </div>
        </form>
      </Card>
      {query.error === "field-map" ? <p className="text-sm text-warning">Field map must be a JSON object of strings.</p> : null}
      {query.error === "scoring" ? <p className="text-sm text-warning">Scoring config must be a JSON object.</p> : null}
      {query.error === "rubric" ? <p className="text-sm text-warning">The rubric could not be saved. Check that every factor has a name.</p> : null}
      {query.error === "rubric-locked" ? <p className="text-sm text-warning">Only a draft rubric can be edited. Copy it to a new draft first.</p> : null}
      {query.saved === "rubric" ? <p className="text-sm text-muted">Draft saved. Scores were not changed.</p> : null}
      {query.saved === "approved" ? <p className="text-sm text-muted">Rubric approved. Re-score when you want new totals. Stages stay as they are.</p> : null}
      {query.formNotice === "1" ? (
        <RubricUpdatePrompt
          added={listParam(query.added)}
          changed={listParam(query.changed)}
          hasRubric={query.hasRubric === "1"}
          lostFactors={listParam(query.lost)}
          removed={listParam(query.removed)}
          slug={position.slug}
        />
      ) : null}
      <PositionTabs
        applicantCount={rows.length}
        tab={tab}
        form={
          <div className="space-y-4">
            <Card className="space-y-3 p-4">
              <h2 className="font-semibold">Application form</h2>
              <p className="text-sm text-muted">Publish a form for this position. The public /apply link is shown on the form.</p>
              <FormBuilder positionId={position.id} positionSlug={position.slug} form={form ?? null} fields={fields} />
            </Card>
            <details className="rounded-xl border border-border bg-card p-4">
              <summary className="cursor-pointer font-semibold">Advanced: Formbricks</summary>
              <div className="mt-3">
                <FormbricksHelp />
              </div>
              <p className="mt-3 text-sm text-muted">
                Legacy. The scoring config JSON is superseded by the Scoring Rubric. It still only flags US-based status and does not reject anyone. Formbricks can still post to the intake webhook.
              </p>
              <form action={save} className="mt-4 grid gap-3">
                <input name="slug" type="hidden" value={position.slug} />
                <label>
                  <Label>Form id</Label>
                  <Input name="formbricksFormId" defaultValue={position.formbricksFormId ?? ""} />
                </label>
                <label>
                  <Label>Public URL</Label>
                  <Input name="publicUrl" defaultValue={position.publicUrl ?? ""} />
                </label>
                <label>
                  <Label>Field map</Label>
                  <Textarea name="fieldMap" defaultValue={JSON.stringify(position.fieldMap ?? {}, null, 2)} />
                </label>
                <label>
                  <Label>Legacy scoring config</Label>
                  <Textarea name="scoringConfig" defaultValue={JSON.stringify(position.scoringConfig ?? {}, null, 2)} />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input name="recalculate" type="checkbox" value="true" />
                  Recalculate the US-based flag for this position
                </label>
                <Button type="submit">Save</Button>
              </form>
            </details>
          </div>
        }
        scoring={
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Scoring Rubric</h2>
        {rubric ? (
          <ScoringEditor
            aiReason={aiStatus.reason}
            choices={rubricChoices
              .filter((choice) => choice.id !== rubric.id)
              .map((choice) => ({ id: choice.id, label: `${choice.positionTitle} · ${choice.title} · v${choice.version}` }))}
            comparisons={
              query.rescored
                ? subjects.map((person) => ({
                    name: person.name,
                    before: person.snapshot?.previous
                      ? `${person.snapshot.previous.total ?? "—"} ${person.snapshot.previous.tier ?? ""}`.trim()
                      : "—",
                    after: person.snapshot ? `${person.snapshot.total ?? "—"} ${tierLabel(person.snapshot)}` : "—",
                  }))
                : []
            }
            formFields={fields.map((field) => ({ key: field.key, label: field.label }))}
            positionId={position.id}
            previews={subjects.map((person) => ({
              applicationId: person.applicationId,
              name: person.name,
              subject: person.subject,
            }))}
            rubric={rubric}
            slug={position.slug}
          />
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted">No rubric yet. A rubric labels applicants. It does not reject them or move their stage.</p>
            <form action={createDraftRubricAction}>
              <input name="positionId" type="hidden" value={position.id} />
              <input name="slug" type="hidden" value={position.slug} />
              <Button type="submit">Start a draft</Button>
            </form>
            {rubricChoices.length ? (
              <form action={copyRubricAction} className="flex flex-wrap items-center gap-2">
                <input name="positionId" type="hidden" value={position.id} />
                <input name="slug" type="hidden" value={position.slug} />
                <select className="h-9 rounded-md border border-border bg-white px-3 text-sm" name="sourceId" aria-label="Copy a rubric">
                  {rubricChoices.map((choice) => (
                    <option key={choice.id} value={choice.id}>
                      {choice.positionTitle} · {choice.title}
                    </option>
                  ))}
                </select>
                <Button type="submit" variant="outline">
                  Copy rubric
                </Button>
              </form>
            ) : null}
          </div>
        )}
      </Card>
        }
        applicants={
          <ApplicantsTable
            admins={admins.map((admin) => ({ id: admin.id, name: admin.name }))}
            aiConfigured={aiStatus.available}
            aiReason={aiStatus.reason}
            rows={rows}
            showPosition={false}
            variant="position"
          />
        }
      />
    </div>
  );
}

function listParam(value: string | string[] | undefined) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}
