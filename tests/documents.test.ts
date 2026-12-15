import { describe, expect, it } from "vitest";

import { isSameStoredDocument, matchDocumentManifest, parseDocumentManifest, siblingResumeTextPath } from "@/lib/document-backfill";
import { validateApplicantUpload } from "@/lib/documents";

const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBP"), Buffer.from("body")]);
const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("docx")]);

describe("document upload validation", () => {
  it("accepts pdf, docx, and images up to 10 MB", () => {
    expect(validateApplicantUpload({ filename: "Resume.PDF", declaredMime: "application/pdf", bytes: pdf, docType: "resume" })).toMatchObject({
      ok: true,
      mimeType: "application/pdf",
      docType: "resume",
    });
    expect(validateApplicantUpload({ filename: "letter.docx", declaredMime: "", bytes: docx, docType: "cover_letter" }).ok).toBe(true);
    expect(validateApplicantUpload({ filename: "scan.png", declaredMime: "image/png", bytes: png, docType: "transcript" }).ok).toBe(true);
    expect(validateApplicantUpload({ filename: "photo.jpg", declaredMime: "image/jpeg", bytes: jpeg, docType: "other" }).ok).toBe(true);
    expect(validateApplicantUpload({ filename: "photo.webp", declaredMime: "image/webp", bytes: webp, docType: "other" }).ok).toBe(true);
  });

  it("rejects the wrong contents, an oversize file, and an unknown type", () => {
    expect(validateApplicantUpload({ filename: "resume.pdf", declaredMime: "application/pdf", bytes: png, docType: "resume" })).toMatchObject({
      ok: false,
    });
    expect(validateApplicantUpload({ filename: "notes.txt", declaredMime: "text/plain", bytes: Buffer.from("hello"), docType: "other" })).toMatchObject({
      ok: false,
    });
    const huge = Buffer.concat([pdf, Buffer.alloc(10 * 1024 * 1024)]);
    expect(validateApplicantUpload({ filename: "resume.pdf", declaredMime: "application/pdf", bytes: huge, docType: "resume" }).ok).toBe(false);
    expect(validateApplicantUpload({ filename: "resume.pdf", declaredMime: "application/pdf", bytes: pdf, docType: "portfolio" }).ok).toBe(false);
    expect(validateApplicantUpload({ filename: "resume.pdf", declaredMime: "image/png", bytes: pdf, docType: "resume" }).ok).toBe(false);
  });
});

describe("document backfill matcher", () => {
  const people = [
    { id: "11111111-1111-4111-8111-111111111111", name: "Ada Lovelace" },
    { id: "22222222-2222-4222-8222-222222222222", name: "Grace Hopper" },
    { id: "33333333-3333-4333-8333-333333333333", name: "grace hopper" },
  ];

  it("matches lower(trim(name)), and reports blanks, misses, and ambiguous names", () => {
    const parsed = parseDocumentManifest(
      [
        "name,doc_type,file_path,source",
        "  Ada Lovelace ,resume,documents/ada/resume.pdf,",
        "Nobody,resume,documents/nobody/resume.pdf,email_import",
        "Grace Hopper,transcript,documents/grace/resume.pdf,formbricks",
        ",resume,documents/blank/resume.pdf,email_import",
        "Ada Lovelace,essay,../secret.pdf,email_import",
      ].join("\n"),
    );
    expect("rows" in parsed).toBe(true);
    if (!("rows" in parsed)) return;
    const matches = matchDocumentManifest(parsed.rows, people);
    expect(matches[0]).toMatchObject({ status: "matched", applicantId: people[0].id, docType: "resume", source: "email_import" });
    expect(matches[1]).toMatchObject({ status: "no_match" });
    expect(matches[2]).toMatchObject({ status: "ambiguous" });
    expect(matches[3]).toMatchObject({ status: "invalid" });
    expect(matches[4]).toMatchObject({ status: "invalid" });
    expect(siblingResumeTextPath("documents/ada/resume.pdf")).toBe("documents/ada/resume.txt");
    expect(
      isSameStoredDocument([{ fileName: "resume.pdf", sizeBytes: 120 }], "resume.pdf", 120),
    ).toBe(true);
    expect(isSameStoredDocument([{ fileName: "resume.pdf", sizeBytes: 120 }], "resume.pdf", 121)).toBe(false);
  });
});
