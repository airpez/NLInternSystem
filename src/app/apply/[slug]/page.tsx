import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/db";
import { formFields, forms, positions } from "@/db/schema";
import { submitPublicForm } from "@/server/form-actions";
import { PublicApplicationForm } from "@/components/public-application-form";

export const maxDuration = 120;

export default function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Loading application…</p>}>
      <ApplyContent params={params} />
    </Suspense>
  );
}

async function ApplyContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const db = getDb();
  const [form] = await db.select().from(forms).where(eq(forms.publicSlug, slug)).limit(1);
  if (!form) notFound();
  const [position] = await db.select().from(positions).where(eq(positions.id, form.positionId)).limit(1);
  const fields = await db.select().from(formFields).where(eq(formFields.formId, form.id)).orderBy(asc(formFields.sortOrder));
  return (
    <main className="mx-auto min-h-screen max-w-xl bg-background px-4 py-10 text-foreground">
      <p className="text-xs tracking-[0.16em] text-muted uppercase">Next Layer</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{form.title}</h1>
      {position ? <p className="mt-1 text-sm text-muted">{position.title}</p> : null}
      {form.status !== "published" ? (
        <p className="mt-8 rounded-xl border border-border bg-card p-4">This form is not accepting applications.</p>
      ) : (
        <>
          {form.intro ? <p className="mt-4 text-sm">{form.intro}</p> : null}
          <PublicApplicationForm
            slug={form.publicSlug}
            submissionId={crypto.randomUUID()}
            action={submitPublicForm}
            fields={fields.map((field) => ({
              key: field.key,
              label: field.label,
              helpText: field.helpText,
              fieldType: field.fieldType,
              required: field.required,
              options: field.options ?? [],
            }))}
          />
        </>
      )}
    </main>
  );
}
