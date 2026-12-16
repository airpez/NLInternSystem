"use server";

import { and, asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { getDb } from "@/db";
import { formFields, forms, positions } from "@/db/schema";
import { validateApplicantUpload } from "@/lib/documents";
import {
  factorsLosingFormKeys,
  formKeysOnFactor,
  formQuestionChanges,
  shouldOfferRubricUpdate,
  type FormQuestionSnapshot,
} from "@/lib/form-question-changes";
import {
  allowFormSubmit,
  defaultInternshipFields,
  fieldMapFromFields,
  reassignedSortOrders,
  uniqueFormFieldKey,
  validateSubmission,
  type FormFieldInput,
} from "@/lib/native-form";
import { editableRubric, listPositionRubrics } from "@/server/rubric-store";
import { slugify } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";
import { insertApplicantDocument } from "@/server/document-storage";
import { createImportLog } from "@/server/import-log";
import { processIntake } from "@/server/intake";
import { scoreSubmittedApplication } from "@/server/rubric-actions";

export async function createTemplateFormAction(positionId: string) {
  const admin = await requireAdmin();
  const db = getDb();
  const [position] = await db.select().from(positions).where(eq(positions.id, positionId)).limit(1);
  if (!position) redirect("/positions");
  const [existing] = await db.select().from(forms).where(eq(forms.positionId, positionId)).limit(1);
  if (existing) redirect(`/positions/${position.slug}`);
  const slug = `${slugify(position.title)}-${position.id.slice(0, 8)}`;
  const [form] = await db
    .insert(forms)
    .values({
      positionId,
      title: `${position.title} application`,
      intro: "Tell us a little about you.",
      status: "draft",
      publicSlug: slug,
      createdBy: admin.id,
    })
    .returning({ id: forms.id });
  await db.insert(formFields).values(
    defaultInternshipFields().map((field, index) => ({
      formId: form.id,
      sortOrder: (index + 1) * 10,
      key: field.key,
      label: field.label,
      helpText: field.helpText ?? null,
      fieldType: field.fieldType,
      required: field.required,
      options: field.options ?? null,
      mapsTo: field.mapsTo ?? null,
    })),
  );
  revalidatePath(`/positions/${position.slug}`);
  const questions = defaultInternshipFields().map((field) => field.label);
  const rubrics = await listPositionRubrics(positionId);
  const hasRubric = Boolean(await editableRubric(rubrics));
  redirect(noticePath(position.slug, { added: questions, changed: [], removed: [], lost: [] }, hasRubric));
}

export async function setFormStatusAction(formId: string, status: "draft" | "published" | "closed") {
  await requireAdmin();
  const db = getDb();
  const [form] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
  if (!form) redirect("/positions");
  if (status === "published") {
    await db
      .update(forms)
      .set({ status: "closed" })
      .where(and(eq(forms.positionId, form.positionId), eq(forms.status, "published")));
  }
  await db.update(forms).set({ status, updatedAt: new Date() }).where(eq(forms.id, formId));
  const [position] = await db.select().from(positions).where(eq(positions.id, form.positionId)).limit(1);
  revalidatePath(`/positions/${position?.slug ?? ""}`);
  revalidatePath(`/apply/${form.publicSlug}`);
  redirect(`/positions/${position?.slug ?? ""}`);
}

export async function addFormFieldAction(formId: string, formData: FormData) {
  await requireAdmin();
  const label = String(formData.get("label") ?? "").trim();
  const fieldType = String(formData.get("fieldType") ?? "text");
  const mapsTo = String(formData.get("mapsTo") ?? "").trim() || null;
  if (!label) redirect("/positions");
  const db = getDb();
  const existing = await db.select({ key: formFields.key }).from(formFields).where(eq(formFields.formId, formId));
  const key = uniqueFormFieldKey(label, existing.map((field) => field.key));
  const [last] = await db
    .select({ sortOrder: formFields.sortOrder })
    .from(formFields)
    .where(eq(formFields.formId, formId))
    .orderBy(sql`${formFields.sortOrder} desc`)
    .limit(1);
  await db.insert(formFields).values({
    formId,
    sortOrder: (last?.sortOrder ?? 0) + 10,
    key,
    label,
    fieldType,
    required: formData.get("required") === "on",
    mapsTo,
    options: null,
  });
  await finishFormEdit(formId, { added: [label], changed: [], removed: [], lost: [] });
}

export async function moveFormFieldAction(formId: string, fieldId: string, direction: "up" | "down") {
  await requireAdmin();
  const db = getDb();
  const rows = await db.select().from(formFields).where(eq(formFields.formId, formId)).orderBy(asc(formFields.sortOrder));
  const index = rows.findIndex((row) => row.id === fieldId);
  const swap = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || swap < 0 || swap >= rows.length) return;
  const current = rows[index];
  const other = rows[swap];
  await db.update(formFields).set({ sortOrder: other.sortOrder }).where(eq(formFields.id, current.id));
  await db.update(formFields).set({ sortOrder: current.sortOrder }).where(eq(formFields.id, other.id));
  await touchForm(formId);
}

export async function reorderFormFieldsAction(formId: string, orderedIds: string[]) {
  await requireAdmin();
  const db = getDb();
  const rows = await db.select().from(formFields).where(eq(formFields.formId, formId)).orderBy(asc(formFields.sortOrder));
  const next = reassignedSortOrders(
    rows.map((row) => ({ id: row.id, sortOrder: row.sortOrder })),
    orderedIds,
  );
  if (!next) return;
  for (const row of next) {
    const current = rows.find((item) => item.id === row.id);
    if (!current || current.sortOrder === row.sortOrder) continue;
    await db.update(formFields).set({ sortOrder: row.sortOrder }).where(eq(formFields.id, row.id));
  }
  await touchForm(formId);
}

export async function updateFormFieldAction(formId: string, fieldId: string, formData: FormData) {
  await requireAdmin();
  const db = getDb();
  const [current] = await db
    .select()
    .from(formFields)
    .where(and(eq(formFields.id, fieldId), eq(formFields.formId, formId)))
    .limit(1);
  if (!current) {
    await touchForm(formId);
    return;
  }
  const label = String(formData.get("label") ?? "").trim();
  const fieldType = String(formData.get("fieldType") ?? current.fieldType);
  const options = parseOptions(String(formData.get("options") ?? ""));
  const storedOptions = fieldType === "select" || fieldType === "multi_select" ? options : null;
  if (!label) {
    await touchForm(formId);
    return;
  }
  const diff = formQuestionChanges([snapshotOf(current)], [
    { key: current.key, label, fieldType, options: storedOptions },
  ]);
  await db
    .update(formFields)
    .set({ label, fieldType, options: storedOptions })
    .where(eq(formFields.id, current.id));
  if (!shouldOfferRubricUpdate(diff, [])) {
    await touchForm(formId);
    return;
  }
  await finishFormEdit(formId, { added: diff.added, changed: diff.changed, removed: [], lost: [] });
}

export async function deleteFormFieldAction(formId: string, fieldId: string) {
  await requireAdmin();
  const db = getDb();
  const [current] = await db
    .select()
    .from(formFields)
    .where(and(eq(formFields.id, fieldId), eq(formFields.formId, formId)))
    .limit(1);
  const [form] = current ? await db.select().from(forms).where(eq(forms.id, formId)).limit(1) : [];
  const lost = form && current ? await lostFactorNames(form.positionId, [current.key]) : [];
  await db.delete(formFields).where(and(eq(formFields.id, fieldId), eq(formFields.formId, formId)));
  if (!current || lost.length === 0) {
    await touchForm(formId);
    return;
  }
  await finishFormEdit(formId, {
    added: [],
    changed: [],
    removed: [current.label],
    lost,
  });
}

export async function submitPublicForm(_previous: { errors: string[] } | null, formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  if (String(formData.get("company") ?? "").trim()) return { errors: [] as string[] };
  const headerStore = await headers();
  const ip = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allowFormSubmit(`${ip}:${slug}`)) return { errors: ["Too many submissions. Try again in a minute."] };

  const db = getDb();
  const [form] = await db.select().from(forms).where(eq(forms.publicSlug, slug)).limit(1);
  if (!form || form.status !== "published") return { errors: ["This form is not accepting applications."] };
  const fields = await db.select().from(formFields).where(eq(formFields.formId, form.id)).orderBy(asc(formFields.sortOrder));
  const values: Record<string, string> = {};
  for (const field of fields) values[field.key] = String(formData.get(field.key) ?? "");
  const fileField = fields.find((field) => field.fieldType === "file");
  const uploaded = fileField ? formData.get(fileField.key) : null;
  const file = uploaded instanceof File && uploaded.size > 0 ? uploaded : null;
  const checked = validateSubmission(fields.map(toInput), values, Boolean(file));
  if (!checked.ok) return { errors: checked.errors };
  if (file && !/\.(pdf|docx)$/i.test(file.name)) return { errors: ["Resume must be a PDF or DOCX."] };

  let bytes: Buffer | null = null;
  if (file) {
    bytes = Buffer.from(await file.arrayBuffer());
    const valid = validateApplicantUpload({
      filename: file.name,
      declaredMime: file.type,
      bytes,
      docType: "resume",
    });
    if (!valid.ok || (valid.ok && !/\.(pdf|docx)$/i.test(valid.filename))) {
      return { errors: [valid.ok ? "Resume must be a PDF or DOCX." : valid.error] };
    }
  }

  const submissionId = String(formData.get("submissionId") ?? "").trim();
  if (!submissionId) return { errors: ["Submission id is missing."] };
  const log = createImportLog();
  log.start({ fileName: file?.name, fileSize: file?.size ?? 0, rowCount: 1 });
  const result = await processIntake(
    {
      event: "responseFinished",
      data: { id: `native:${submissionId}`, finished: true, data: checked.answers, dataByQuestionCode: checked.answers },
    },
    undefined,
    { positionId: form.positionId, fieldMap: fieldMapFromFields(fields) },
  );

  if (!result.duplicate && bytes && file) {
    const valid = validateApplicantUpload({ filename: file.name, declaredMime: file.type, bytes, docType: "resume" });
    if (valid.ok) {
      try {
        await db.transaction(async (tx) => {
          const saved = await insertApplicantDocument(tx, {
            applicantId: result.applicantId,
            filename: valid.filename,
            mimeType: valid.mimeType,
            bytes,
            docType: "resume",
            source: "form",
            uploadedBy: null,
          });
          log.file({ fileName: valid.filename, size: bytes.length, upload: "ok", extraction: saved.extraction, chars: saved.chars });
        });
      } catch {
        log.file({ fileName: file.name, size: bytes.length, upload: "failed", extraction: "failed" });
      }
    }
  }
  log.finish();
  if (!result.duplicate) {
    const applicationId = result.applicationId;
    after(async () => {
      await scoreSubmittedApplication(applicationId);
    });
  }
  redirect(`/apply/${slug}/thanks`);
}

async function touchForm(formId: string) {
  const slug = await positionSlugForForm(formId);
  revalidatePath(`/positions/${slug}`);
  redirect(`/positions/${slug}?tab=form`);
}

async function finishFormEdit(
  formId: string,
  notice: { added: string[]; changed: string[]; removed: string[]; lost: string[] },
) {
  const db = getDb();
  const [form] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
  const [position] = form ? await db.select().from(positions).where(eq(positions.id, form.positionId)).limit(1) : [];
  const slug = position?.slug ?? "";
  revalidatePath(`/positions/${slug}`);
  const rubrics = form ? await listPositionRubrics(form.positionId) : [];
  const hasRubric = Boolean(await editableRubric(rubrics));
  if (shouldOfferRubricUpdate({ added: notice.added, changed: notice.changed, removed: notice.removed.map((label) => ({ key: "", label })) }, notice.lost)) {
    redirect(noticePath(slug, notice, hasRubric));
  }
  redirect(`/positions/${slug}?tab=form`);
}

function noticePath(
  slug: string,
  notice: { added: string[]; changed: string[]; removed: string[]; lost: string[] },
  hasRubric: boolean,
) {
  const params = new URLSearchParams({ tab: "form", formNotice: "1", hasRubric: hasRubric ? "1" : "0" });
  for (const label of notice.added) params.append("added", label);
  for (const label of notice.changed) params.append("changed", label);
  for (const label of notice.removed) params.append("removed", label);
  for (const name of notice.lost) params.append("lost", name);
  return `/positions/${slug}?${params.toString()}`;
}

async function positionSlugForForm(formId: string) {
  const db = getDb();
  const [form] = await db.select().from(forms).where(eq(forms.id, formId)).limit(1);
  const [position] = form ? await db.select().from(positions).where(eq(positions.id, form.positionId)).limit(1) : [];
  return position?.slug ?? "";
}

async function lostFactorNames(positionId: string, removedKeys: string[]) {
  const rubrics = await listPositionRubrics(positionId);
  const rubric = await editableRubric(rubrics);
  if (!rubric) return [];
  return factorsLosingFormKeys(
    rubric.factors.map((factor) => ({ name: factor.name, keys: formKeysOnFactor(factor) })),
    removedKeys,
  );
}

function snapshotOf(field: typeof formFields.$inferSelect): FormQuestionSnapshot {
  return {
    key: field.key,
    label: field.label,
    fieldType: field.fieldType,
    options: field.options ?? null,
  };
}

function parseOptions(value: string) {
  const options = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return options.length ? options : null;
}

function toInput(field: typeof formFields.$inferSelect): FormFieldInput {
  return {
    key: field.key,
    label: field.label,
    helpText: field.helpText,
    fieldType: field.fieldType,
    required: field.required,
    options: field.options,
    mapsTo: field.mapsTo,
  };
}
