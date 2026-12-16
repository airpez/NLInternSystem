import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ApplicantsTable } from "@/components/applicants-table";
import { FormBuilder } from "@/components/form-builder";
import { FormbricksHelp } from "@/components/formbricks-help";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { trackLabel } from "@/lib/tracks";
import { updatePositionFormAction } from "@/server/actions";
import { getDb } from "@/db";
import { formFields, forms } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { getPositionBySlug, listActiveAdmins, listApplications } from "@/server/queries";

export default function PositionPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string }>;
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
  searchParams: Promise<{ error?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const position = await getPositionBySlug(slug);
  if (!position) notFound();
  const [rows, admins] = await Promise.all([listApplications(slug), listActiveAdmins()]);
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
        <p className="mt-1 text-sm text-muted">
          {trackLabel(position.track, position.trackName)} · {position.status}
          {position.locationNote ? ` · ${position.locationNote}` : ""}
        </p>
      </header>
      {query.error === "field-map" ? <p className="text-sm text-warning">Field map must be a JSON object of strings.</p> : null}
      {query.error === "scoring" ? <p className="text-sm text-warning">Scoring config must be a JSON object.</p> : null}
      <Card className="p-4">
        <h2 className="font-semibold">Formbricks</h2>
        <div className="mt-3">
          <FormbricksHelp />
        </div>
        <p className="mt-3 text-sm text-muted">
          Map each question id or question code to an applicant field. Leave scoring config empty to keep the default US-based flag.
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
            <Label>Scoring config</Label>
            <Textarea name="scoringConfig" defaultValue={JSON.stringify(position.scoringConfig ?? {}, null, 2)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input name="recalculate" type="checkbox" value="true" />
            Recalculate the US-based flag for this position
          </label>
          <Button type="submit">Save</Button>
        </form>
      </Card>
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Application form</h2>
        <p className="text-sm text-muted">Publish a form for this position. Formbricks can still post to the intake webhook.</p>
        <FormBuilder
          positionId={position.id}
          positionSlug={position.slug}
          form={form ?? null}
          fields={fields}
        />
      </Card>
      <ApplicantsTable rows={rows} showPosition={false} admins={admins.map((admin) => ({ id: admin.id, name: admin.name }))} />
    </div>
  );
}
