"use client";

import { useRef, useState } from "react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { canPreviewInline, docTypeLabel, DOC_TYPES, formatBytes } from "@/lib/documents";
import { formatWhen } from "@/lib/utils";
import { deleteDocumentAction, uploadDocumentAction } from "@/server/document-actions";

export type ApplicantDocumentItem = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  docType: string;
  createdAt: string;
};

export function ApplicantDocuments({
  applicationId,
  documents,
  deleteError,
  emptyLabel = "No documents yet.",
}: {
  applicationId: string;
  documents: ApplicantDocumentItem[];
  deleteError: boolean;
  emptyLabel?: string;
}) {
  const [state, action, pending] = useActionState(uploadDocumentAction, null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <div className="space-y-4">
      <form action={action} ref={formRef} className="space-y-3">
        <input name="applicationId" type="hidden" value={applicationId} />
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Document type</span>
          <select name="docType" className="h-9 rounded-md border border-border bg-white px-3" defaultValue="resume">
            {DOC_TYPES.map((type) => (
              <option key={type} value={type}>
                {docTypeLabel(type)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`block w-full rounded-xl border border-dashed px-4 py-8 text-sm ${dragging ? "border-accent bg-[#e7f2f1]" : "border-border bg-[#fbf8f2]"}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files?.[0];
            if (!file || !inputRef.current) return;
            const transfer = new DataTransfer();
            transfer.items.add(file);
            inputRef.current.files = transfer.files;
            setFileName(file.name);
          }}
        >
          {fileName ? fileName : "Drop a PDF, DOCX, PNG, JPG, or WebP here, or click to choose a file. 10 MB maximum."}
        </button>
        <input
          ref={inputRef}
          name="file"
          type="file"
          accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
          className="sr-only"
          required
          onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")}
        />
        <Button disabled={pending} type="submit">
          {pending ? "Uploading…" : "Upload document"}
        </Button>
        {state?.error ? <p className="text-sm text-warning">{state.error}</p> : null}
        {deleteError ? <p className="text-sm text-warning">The file could not be removed. The applicant was kept.</p> : null}
      </form>

      {documents.length === 0 ? (
        <p className="text-sm text-muted">{emptyLabel}</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {documents.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{document.fileName}</p>
                <p className="text-xs text-muted">
                  {docTypeLabel(document.docType)} · {formatBytes(document.sizeBytes)} · {formatWhen(document.createdAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {canPreviewInline(document.mimeType) ? (
                  <a className="underline" href={`/api/documents/${document.id}`} target="_blank" rel="noreferrer">
                    Preview
                  </a>
                ) : null}
                <a className="underline" href={`/api/documents/${document.id}?download=1`}>
                  Download
                </a>
                <DeleteDocument applicationId={applicationId} documentId={document.id} fileName={document.fileName} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DeleteDocument({
  applicationId,
  documentId,
  fileName,
}: {
  applicationId: string;
  documentId: string;
  fileName: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="text-sm underline" type="button" onClick={() => dialogRef.current?.showModal()}>
        Delete
      </button>
      <dialog ref={dialogRef} className="w-[min(28rem,calc(100%-2rem))] rounded-xl border border-border p-5">
        <p className="font-medium">Delete {fileName}?</p>
        <p className="mt-2 text-sm text-muted">This removes the file. The applicant stays.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="rounded-md border border-border px-3 py-2 text-sm" type="button" onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <form action={deleteDocumentAction.bind(null, applicationId, documentId)}>
            <button className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground" type="submit">
              Delete document
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
