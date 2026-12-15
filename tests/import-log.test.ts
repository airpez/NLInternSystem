import { describe, expect, it } from "vitest";

import { describeHeaderMapping, redactImportText } from "@/server/import-log";

describe("import log redaction", () => {
  it("masks phone numbers and leaves the dedupe key", () => {
    const line = redactImportText(
      "[import ab12cd] row 2 key=email:ada@example.com action=updated changed=phone us_based=yes derived=no 555-010-1234",
    );
    expect(line).toContain("key=email:ada@example.com");
    expect(line).toContain("changed=phone");
    expect(line).toContain("***-***-1234");
    expect(line).not.toContain("555-010-1234");
    expect(redactImportText("call (415) 555-0199 today")).toBe("call ***-***-0199 today");
    expect(redactImportText("key=name:ada|2026-08-26")).toBe("key=name:ada|2026-08-26");
  });

  it("drops email bodies, extracted text, tokens, and env values", () => {
    const body = redactImportText('email_text="Hello Lee, call me" extracted_text: full resume body');
    expect(body).toContain("email_text=[redacted]");
    expect(body).toContain("extracted_text=[redacted]");
    expect(body).not.toContain("Hello Lee");
    expect(body).not.toContain("full resume");
    expect(redactImportText('resume_text="secret words"')).toBe("resume_text=[redacted]");
    const secrets = redactImportText(
      "whsec_abc123 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature postgresql://postgres:secret@localhost/db DATABASE_URL=postgres://hidden SUPABASE_SERVICE_ROLE_KEY=service-role-value",
    );
    expect(secrets).toContain("whsec_[redacted]");
    expect(secrets).not.toContain("eyJhbGci");
    expect(secrets).toContain("[redacted-token]");
    expect(secrets).not.toContain("postgresql://");
    expect(secrets).toContain("DATABASE_URL=[redacted]");
    expect(secrets).toContain("SUPABASE_SERVICE_ROLE_KEY=[redacted]");
    expect(secrets).not.toContain("service-role-value");
  });

  it("flags ignored headers and missing template fields", () => {
    const described = describeHeaderMapping(
      ["score", "name", "notes"],
      { score: "hand_score", name: "name", notes: "" },
    );
    expect(described.mapped).toEqual([
      { header: "score", field: "hand_score" },
      { header: "name", field: "name" },
      { header: "notes", field: "" },
    ]);
    expect(described.ignored).toEqual(["notes"]);
    expect(described.missing).toContain("school");
    expect(described.missing).not.toContain("score");
    expect(described.missing).not.toContain("name");
  });
});
