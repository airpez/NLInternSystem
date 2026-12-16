"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { FORM_FIELD_TYPES, FORM_MAP_TARGETS } from "@/lib/native-form";
import {
  addFormFieldAction,
  createTemplateFormAction,
  deleteFormFieldAction,
  moveFormFieldAction,
  reorderFormFieldsAction,
  setFormStatusAction,
  updateFormFieldAction,
} from "@/server/form-actions";

type FieldRow = {
  id: string;
  sortOrder: number;
  key: string;
  label: string;
  helpText: string | null;
  fieldType: string;
  required: boolean;
  mapsTo: string | null;
  options: string[] | null;
};

export function FormBuilder({
  positionId,
  positionSlug,
  form,
  fields,
}: {
  positionId: string;
  positionSlug: string;
  form: { id: string; title: string; status: string; publicSlug: string; intro: string | null } | null;
  fields: FieldRow[];
}) {
  const [copied, setCopied] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!form) {
    return (
      <form action={createTemplateFormAction.bind(null, positionId)}>
        <Button type="submit">Start from the internship template</Button>
      </form>
    );
  }
  const publicPath = `/apply/${form.publicSlug}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{form.title}</p>
          <p className="text-sm text-muted">Status: {form.status}</p>
        </div>
        <div className="flex gap-2">
          {form.status === "published" ? (
            <form action={setFormStatusAction.bind(null, form.id, "draft")}>
              <Button type="submit" variant="outline">Unpublish</Button>
            </form>
          ) : (
            <form action={setFormStatusAction.bind(null, form.id, "published")}>
              <Button type="submit">Publish</Button>
            </form>
          )}
          <form action={setFormStatusAction.bind(null, form.id, "closed")}>
            <Button type="submit" variant="outline">Close</Button>
          </form>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Public URL</span>
        <code>{publicPath}</code>
        <button
          type="button"
          className="underline"
          onClick={async () => {
            await navigator.clipboard.writeText(`${window.location.origin}${publicPath}`);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <DndContext id={`form-fields-${form.id}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => onDragEnd(form.id, fields, event)}>
        <SortableContext items={fields.map((field) => field.id)} strategy={verticalListSortingStrategy}>
          <ol className="space-y-2">
            {fields.map((field, index) => (
              <SortableField key={field.id} field={field} index={index} total={fields.length} formId={form.id} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <form action={addFormFieldAction.bind(null, form.id)} className="grid gap-2 md:grid-cols-4">
        <input name="label" aria-label="Field label" placeholder="Label" required className="h-9 rounded-md border border-border px-3 text-sm" />
        <select name="fieldType" aria-label="Field type" className="h-9 rounded-md border border-border px-3 text-sm">
          {FORM_FIELD_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <select name="mapsTo" aria-label="Maps to" className="h-9 rounded-md border border-border px-3 text-sm">
          <option value="">Answers only</option>
          {FORM_MAP_TARGETS.map((target) => <option key={target} value={target}>{target}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input name="required" type="checkbox" /> Required
        </label>
        <Button type="submit">Add field</Button>
      </form>
      <p className="text-xs text-muted">Preview the public page at {publicPath} after you publish. Position: {positionSlug}</p>
    </div>
  );
}

function onDragEnd(formId: string, fields: FieldRow[], event: DragEndEvent) {
  const { active, over } = event;
  if (!over || active.id === over.id) return;
  const ids = fields.map((field) => field.id);
  const oldIndex = ids.indexOf(String(active.id));
  const newIndex = ids.indexOf(String(over.id));
  if (oldIndex < 0 || newIndex < 0) return;
  void reorderFormFieldsAction(formId, arrayMove(ids, oldIndex, newIndex));
}

function SortableField({
  field,
  index,
  total,
  formId,
}: {
  field: FieldRow;
  index: number;
  total: number;
  formId: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm ${isDragging ? "opacity-70" : ""}`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-[#f7f3ea]"
          aria-label={`Drag to reorder ${field.label}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <div>
          <p className="font-medium">
            {field.label}
            {field.required ? " *" : ""}
          </p>
          <p className="text-muted">
            {field.fieldType}
            {field.mapsTo ? ` → ${field.mapsTo}` : " → answers only"}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        {index > 0 ? (
          <form action={moveFormFieldAction.bind(null, formId, field.id, "up")}>
            <Button type="submit" variant="outline">
              Up
            </Button>
          </form>
        ) : null}
        {index < total - 1 ? (
          <form action={moveFormFieldAction.bind(null, formId, field.id, "down")}>
            <Button type="submit" variant="outline">
              Down
            </Button>
          </form>
        ) : null}
        <form action={deleteFormFieldAction.bind(null, formId, field.id)}>
          <Button type="submit" variant="outline">
            Delete
          </Button>
        </form>
      </div>
      <details className="w-full">
        <summary className="cursor-pointer text-xs text-muted">Edit question</summary>
        <form action={updateFormFieldAction.bind(null, formId, field.id)} className="mt-2 grid gap-2 md:grid-cols-3">
          <input name="label" aria-label={`Label for ${field.label}`} defaultValue={field.label} required className="h-9 rounded-md border border-border px-3 text-sm" />
          <select name="fieldType" aria-label={`Type for ${field.label}`} defaultValue={field.fieldType} className="h-9 rounded-md border border-border px-3 text-sm">
            {FORM_FIELD_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <input
            name="options"
            aria-label={`Options for ${field.label}`}
            defaultValue={(field.options ?? []).join(", ")}
            placeholder="Options, comma separated"
            className="h-9 rounded-md border border-border px-3 text-sm"
          />
          <Button type="submit" variant="outline">
            Save question
          </Button>
        </form>
      </details>
    </li>
  );
}
