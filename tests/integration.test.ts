import { readFileSync } from "node:fs";
import { eq, inArray, like } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { activities, admins, applicants, applications, positions } from "@/db/schema";
import { mapCsvRows, parseCsv } from "@/lib/csv";
import { importApplicants } from "@/server/csv-import";
import { processIntake, type FormbricksPayload } from "@/server/intake";

const databaseUrl = process.env.DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;

describeDb("database", () => {
  const db = getDb();

  afterAll(async () => {
    const imported = await db
      .select({ id: applicants.id })
      .from(applicants)
      .where(like(applicants.email, "import.applicant.%@example.com"));
    const vitestRows = await db
      .select({ id: applicants.id })
      .from(applicants)
      .where(like(applicants.email, "vitest-%"));
    const ids = [...imported, ...vitestRows].map((row) => row.id);
    if (ids.length) await db.delete(applicants).where(inArray(applicants.id, ids));
    await db.delete(positions).where(like(positions.slug, "vitest-%"));
  });

  it("imports the 47-row sample and dedupes a second pass", async () => {
    await db.delete(applicants).where(like(applicants.email, "import.applicant.%@example.com"));
    const [owner] = await db.select().from(admins).limit(1);
    expect(owner).toBeTruthy();

    const text = readFileSync("sample/applicants.csv", "utf8");
    const table = parseCsv(text);
    const mapping = Object.fromEntries(table.headers.map((header) => [header, header]));
    const rows = mapCsvRows({ headers: table.headers, rows: table.rows, mapping });
    const first = await importApplicants({ rows, defaultPositionId: null, adminId: owner!.id });
    expect(first.createdApplicants).toBe(47);
    expect(first.createdApplications).toBe(47);
    expect(first.errors).toEqual([]);

    const created = await db
      .select({ source: applicants.source, email: applicants.email })
      .from(applicants)
      .where(like(applicants.email, "import.applicant.%@example.com"));
    expect(created).toHaveLength(47);
    expect(created.every((row) => row.source === "csv_import")).toBe(true);

    const logs = await db
      .select({ id: activities.id })
      .from(activities)
      .innerJoin(applications, eq(activities.applicationId, applications.id))
      .innerJoin(applicants, eq(applications.applicantId, applicants.id))
      .where(like(applicants.email, "import.applicant.%@example.com"));
    expect(logs.length).toBeGreaterThanOrEqual(47);

    const second = await importApplicants({ rows, defaultPositionId: null, adminId: owner!.id });
    expect(second.createdApplicants).toBe(0);
    expect(second.updatedApplicants).toBe(47);
    expect(second.createdApplications).toBe(0);
    expect(second.matchedApplications).toBe(47);

    const nonUs = await db
      .select({ email: applicants.email, meets: applications.meetsRequirements, reasons: applications.requirementReasons })
      .from(applications)
      .innerJoin(applicants, eq(applications.applicantId, applicants.id))
      .where(eq(applicants.email, "import.applicant.07@example.com"));
    expect(nonUs[0]?.meets).toBe(false);
    expect(nonUs[0]?.reasons).toContain("Not based in the US");
  });

  it("dedupes two CSV rows with one email inside a single import", async () => {
    const [owner] = await db.select().from(admins).limit(1);
    const [position] = await db.select().from(positions).where(eq(positions.slug, "software-factory-intern")).limit(1);
    const table = parseCsv(
      "name,email,school,us_based\nOne,vitest-dup@example.com,Old,yes\nTwo,vitest-dup@example.com,New,yes\n",
    );
    const rows = mapCsvRows({
      headers: table.headers,
      rows: table.rows,
      mapping: { name: "name", email: "email", school: "school", us_based: "us_based" },
    });
    const summary = await importApplicants({
      rows,
      defaultPositionId: position!.id,
      adminId: owner!.id,
    });
    expect(summary.duplicateEmails).toEqual(["vitest-dup@example.com"]);
    expect(summary.createdApplicants).toBe(1);
    expect(summary.createdApplications).toBe(1);
    const [saved] = await db.select().from(applicants).where(eq(applicants.email, "vitest-dup@example.com"));
    expect(saved?.name).toBe("Two");
    expect(saved?.school).toBe("New");
    expect(saved?.source).toBe("csv_import");
  });

  it("stores the PDF columns and rejects a score outside 1-5", async () => {
    const [owner] = await db.select().from(admins).limit(1);
    const [position] = await db.select().from(positions).where(eq(positions.slug, "software-factory-intern")).limit(1);
    const table = parseCsv(
      [
        "score,name,school,year_or_grad,major,based_in,key_skills,notable_work,resume_attached,why_this_score,applied_date,emails,url_1,url_2,url_3,email_text,phone",
        '4,PDF Person,State U,2026,CS,London,Python,A paper,yes,Strong writing,12/10/2024,"vitest-pdf@example.com; other@example.com",https://a.example,https://b.example,,"Hello Lee,',
        'this is the email.",555-0100',
        "9,Bad Score,State U,2026,CS,London,,,,,1/2/2024,vitest-bad-score@example.com,,,,,",
      ].join("\n"),
    );
    const mapping = Object.fromEntries(table.headers.map((header) => [header, header === "score" ? "hand_score" : header]));
    const rows = mapCsvRows({ headers: table.headers, rows: table.rows, mapping });
    const summary = await importApplicants({
      rows,
      defaultPositionId: position!.id,
      adminId: owner!.id,
    });
    expect(summary.errors).toEqual([
      "vitest-bad-score@example.com: score must be an integer from 1 to 5 (got 9)",
    ]);
    expect(summary.createdApplicants).toBe(1);
    const [missing] = await db.select().from(applicants).where(eq(applicants.email, "vitest-bad-score@example.com"));
    expect(missing).toBeUndefined();

    const [saved] = await db.select().from(applicants).where(eq(applicants.email, "vitest-pdf@example.com"));
    expect(saved?.handScore).toBe(4);
    expect(saved?.name).toBe("PDF Person");
    expect(saved?.school).toBe("State U");
    expect(saved?.yearOrGrad).toBe("2026");
    expect(saved?.major).toBe("CS");
    expect(saved?.basedIn).toBe("London");
    expect(saved?.usBased).toBeNull();
    expect(saved?.keySkills).toBe("Python");
    expect(saved?.notableWork).toBe("A paper");
    expect(saved?.resumeAttached).toBe("yes");
    expect(saved?.whyThisScore).toBe("Strong writing");
    expect(saved?.appliedDate).toBe("2024-12-10");
    expect(saved?.emails).toEqual(["vitest-pdf@example.com", "other@example.com"]);
    expect(saved?.url1).toBe("https://a.example");
    expect(saved?.url2).toBe("https://b.example");
    expect(saved?.url3).toBeNull();
    expect(saved?.emailText).toBe("Hello Lee,\nthis is the email.");
    expect(saved?.phone).toBe("555-0100");

    const [application] = await db
      .select({ stageId: applications.stageId })
      .from(applications)
      .where(eq(applications.applicantId, saved!.id));
    const kinds = await db
      .select({ type: activities.type })
      .from(activities)
      .innerJoin(applications, eq(activities.applicationId, applications.id))
      .where(eq(applications.applicantId, saved!.id));
    expect(kinds.map((row) => row.type)).toEqual(["import"]);
    expect(application?.stageId).toBeTruthy();
  });

  it("accepts a Formbricks response once and ignores the retry", async () => {
    const responseId = `vitest-response-${Date.now()}`;
    const payload: FormbricksPayload = {
      event: "responseFinished",
      data: {
        id: responseId,
        surveyId: "replace-with-formbricks-survey-id-software",
        finished: true,
        data: {
          q_name: "Vitest Applicant",
          q_email: "vitest-intake@example.com",
          q_school: "Sample University",
          q_city_state: "Austin, TX",
          q_us_based: "No",
          q_short_1: "A short answer.",
          q_resume: ["https://files.example.com/vitest-resume.pdf"],
          position_slug: "software-factory-intern",
        },
      },
    };
    const pdf = Buffer.from(
      "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 57>>stream\nBT /F1 18 Tf 36 90 Td (Internship resume text) Tj ET\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
    );
    const deps = {
      download: async () => ({ filename: "resume.pdf", bytes: pdf, contentType: "application/pdf" }),
      upload: async () => undefined,
    };
    const first = await processIntake(payload, deps);
    const second = await processIntake(payload, deps);
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.applicationId).toBe(first.applicationId);

    const matches = await db
      .select()
      .from(applications)
      .where(eq(applications.formbricksResponseId, responseId));
    expect(matches).toHaveLength(1);
    expect(matches[0]?.answers).toMatchObject({ short_answer_1: "A short answer." });
    expect(matches[0]?.meetsRequirements).toBe(false);

    const [person] = await db.select().from(applicants).where(eq(applicants.email, "vitest-intake@example.com"));
    expect(person?.source).toBe("form");
    expect(person?.city).toBe("Austin");
    expect(person?.usBased).toBe(false);
    expect(person?.resumePath).toContain(person?.id);
  });

  it("lets an allowlisted admin read through RLS and blocks everyone else", async () => {
    const sql = postgres(databaseUrl!, { max: 1, prepare: false });
    try {
      const stranger = await asRole(sql, "stranger@nextlayer.us");
      expect(stranger).toBe(0);
      const outsider = await asRole(sql, "outsider@gmail.com");
      expect(outsider).toBe(0);
      const admin = await asRole(sql, "sample.one@nextlayer.us");
      expect(admin).toBeGreaterThan(0);
      let anonDenied = false;
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe("set local role anon");
          await tx`select id from public.applicants`;
        });
      } catch {
        anonDenied = true;
      }
      expect(anonDenied).toBe(true);
    } finally {
      await sql.end();
    }
  });
});

async function asRole(sql: postgres.Sql, email: string) {
  return sql.begin(async (tx) => {
    await tx.unsafe("set local role authenticated");
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({
      email,
      role: "authenticated",
    })}, true)`;
    const rows = await tx`select id from public.applicants`;
    return rows.length;
  });
}
