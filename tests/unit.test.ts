import { describe, expect, it } from "vitest";

import {
  decideAccess,
  devLoginAllowed,
  isNextLayerEmail,
  magicLinkRedirectTo,
  prepareMagicLink,
} from "@/lib/access";
import { applicantDedupeKey, parseAppliedDate, parseEmailList, parseHandScore } from "@/lib/applicant-fields";
import { dedupeApplicants, mapCsvRows, parseCsv, partitionImportRows, suggestField } from "@/lib/csv";
import { inferUsBased } from "@/lib/us-based";
import { emailDeliveryPlan, renderTemplate, ruleMatches, type EmailRuleMatch } from "@/lib/email";
import { mapFieldMap, parseUsBased } from "@/lib/map-answers";
import { evaluateRequirements } from "@/lib/scoring";
import { isActiveTrackSlug, prepareTrack, trackLabel } from "@/lib/tracks";
import { signWebhook, verifyFormbricksWebhook } from "@/lib/webhook";

const SECRET = "whsec_bG9jYWwtZGV2LW9ubHktbm90LWEtcmVhbC1zZWNyZXQ=";

describe("allowlist", () => {
  it("accepts an active @nextlayer.us admin and rejects everyone else", () => {
    expect(isNextLayerEmail("Ada@NextLayer.us")).toBe(true);
    expect(decideAccess("ada@nextlayer.us", { active: true })).toBe("ok");
    expect(decideAccess("ada@gmail.com", { active: true })).toBe("domain");
    expect(decideAccess("ada@nextlayer.us", null)).toBe("allowlist");
    expect(decideAccess("ada@nextlayer.us", { active: false })).toBe("allowlist");
    expect(decideAccess(null, null)).toBe("missing");
  });

  it("asks for a magic link only for @nextlayer.us addresses", () => {
    expect(prepareMagicLink("  Ada@NextLayer.us ")).toEqual({ ok: true, email: "ada@nextlayer.us" });
    expect(prepareMagicLink("ada@gmail.com").ok).toBe(false);
    expect(prepareMagicLink("").ok).toBe(false);
    expect(magicLinkRedirectTo("http://localhost:3000/")).toBe("http://localhost:3000/auth/callback");
  });

  it("allows the local dev sign-in only on localhost against local Supabase", () => {
    expect(
      devLoginAllowed({
        allowFlag: "true",
        supabaseUrl: "http://127.0.0.1:54321",
        host: "localhost:3000",
      }),
    ).toBe(true);
    expect(
      devLoginAllowed({
        allowFlag: "true",
        supabaseUrl: "https://ydmslwqghbquqrmsigye.supabase.co",
        host: "localhost:3000",
      }),
    ).toBe(false);
    expect(
      devLoginAllowed({
        allowFlag: "false",
        supabaseUrl: "http://127.0.0.1:54321",
        host: "localhost:3000",
      }),
    ).toBe(false);
  });
});

describe("tracks", () => {
  it("builds a stable slug from the display name and keeps unknown slugs readable", () => {
    expect(prepareTrack("  Software   factory ")).toEqual({
      ok: true,
      name: "Software factory",
      slug: "software-factory",
    });
    expect(prepareTrack("Consulting")).toEqual({ ok: true, name: "Consulting", slug: "consulting" });
    expect(prepareTrack("   ").ok).toBe(false);
    expect(trackLabel("software_factory", "Software factory")).toBe("Software factory");
    expect(trackLabel("software_factory", null)).toBe("software factory");
    expect(isActiveTrackSlug("consulting", ["consulting"])).toBe(true);
    expect(isActiveTrackSlug("software_factory", ["consulting"])).toBe(false);
  });
});

describe("requirements flag", () => {
  it("flags non-US applicants and keeps unknown status flagged under the default filter", () => {
    expect(evaluateRequirements({ usBased: true, config: {} }).meets).toBe(true);
    const outside = evaluateRequirements({ usBased: false, config: {} });
    expect(outside.meets).toBe(false);
    expect(outside.reasons).toContain("Not based in the US");
    expect(evaluateRequirements({ usBased: null, config: {} }).meets).toBe(false);
    expect(evaluateRequirements({ usBased: false, config: { hard_filters: [] } }).meets).toBe(true);
  });
});

describe("email adapter", () => {
  it("stays off until a provider is configured", () => {
    expect(emailDeliveryPlan(undefined).status).toBe("skipped_no_provider");
    expect(emailDeliveryPlan("resend").status).toBe("skipped_no_provider");
    expect(emailDeliveryPlan("resend", { resendKey: "secret", from: "alerts@example.com" }).status).toBe("ready");
    expect(emailDeliveryPlan("postmark").status).toBe("failed");
  });

  it("fills applicant_name and position_title and leaves unknown tokens in place", () => {
    const body = "Hi {{applicant_name}},\n\nThank you for applying to the {{position_title}} role at Next Layer.";
    expect(
      renderTemplate(body, {
        applicant_name: "Sample Applicant",
        position_title: "Software Factory Intern",
      }),
    ).toBe("Hi Sample Applicant,\n\nThank you for applying to the Software Factory Intern role at Next Layer.");
    expect(renderTemplate("Hello {{track_name}}", {})).toBe("Hello {{track_name}}");
  });

  it("matches active rules by event, stage, and track", () => {
    const rule = (overrides: Partial<EmailRuleMatch>): EmailRuleMatch => ({
      active: true,
      event: "stage_entered",
      stageId: "stage-new",
      trackSlug: null,
      ...overrides,
    });
    const entered = { event: "stage_entered" as const, stageId: "stage-new", trackSlug: "consulting" };
    expect(ruleMatches(rule({}), entered)).toBe(true);
    expect(ruleMatches(rule({ active: false }), entered)).toBe(false);
    expect(ruleMatches(rule({ event: "form_submitted", stageId: null }), entered)).toBe(false);
    expect(ruleMatches(rule({ stageId: "stage-other" }), entered)).toBe(false);
    expect(ruleMatches(rule({ trackSlug: "consulting" }), entered)).toBe(true);
    expect(ruleMatches(rule({ trackSlug: "software_factory" }), entered)).toBe(false);
    expect(
      ruleMatches(rule({ event: "manual", stageId: null }), {
        event: "form_submitted",
        stageId: null,
        trackSlug: null,
      }),
    ).toBe(false);
  });
});

describe("form mapping", () => {
  const fieldMap = {
    q_name: "name",
    q_email: "email",
    q_city_state: "city_state",
    q_us_based: "us_based",
    q_resume: "resume",
    q_short_1: "short_answer_1",
    position_slug: "position_slug",
  };

  it("maps question ids and question codes onto applicant fields", () => {
    const mapped = mapFieldMap({
      fieldMap,
      data: {
        q_name: "Sample Applicant",
        q_city_state: "Austin, TX",
        q_resume: ["https://files.example.com/resume.pdf"],
        position_slug: "software-factory-intern",
      },
      dataByQuestionCode: {
        q_email: "Sample@Example.com",
        q_us_based: "Yes",
        q_short_1: "I like building tools.",
      },
    });
    expect(mapped.email).toBe("sample@example.com");
    expect(mapped.city).toBe("Austin");
    expect(mapped.state).toBe("TX");
    expect(mapped.usBased).toBe(true);
    expect(mapped.positionSlug).toBe("software-factory-intern");
    expect(mapped.resumeUrls).toEqual(["https://files.example.com/resume.pdf"]);
    expect(mapped.answers.short_answer_1).toBe("I like building tools.");
  });

  it("reads a hidden position slug even when the field map omits it", () => {
    const mapped = mapFieldMap({
      fieldMap: { q_email: "email" },
      data: { q_email: "a@example.com", position_slug: "consulting-intern" },
    });
    expect(mapped.positionSlug).toBe("consulting-intern");
  });

  it("parses US answers", () => {
    expect(parseUsBased("No")).toBe(false);
    expect(parseUsBased("")).toBe(null);
  });
});

describe("webhook signature", () => {
  const body = JSON.stringify({ event: "responseFinished" });

  function headers(signature: string, timestamp = String(Math.floor(Date.now() / 1000))) {
    return { id: "msg_1", timestamp, signature };
  }

  it("accepts a valid Formbricks signature and rejects a bad one", () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = signWebhook({ id: "msg_1", timestamp, body, secret: SECRET });
    expect(() =>
      verifyFormbricksWebhook({
        body,
        secret: SECRET,
        headers: headers(`v1,${signature}`, timestamp),
      }),
    ).not.toThrow();
    expect(() =>
      verifyFormbricksWebhook({
        body,
        secret: SECRET,
        headers: headers("v1,bm90LXRoZS1zaWduYXR1cmU", timestamp),
      }),
    ).toThrow(/Invalid webhook signature/);
  });

  it("rejects a stale timestamp", () => {
    const timestamp = String(Math.floor(Date.now() / 1000) - 3600);
    const signature = signWebhook({ id: "msg_1", timestamp, body, secret: SECRET });
    expect(() =>
      verifyFormbricksWebhook({
        body,
        secret: SECRET,
        headers: headers(`v1,${signature}`, timestamp),
      }),
    ).toThrow(/tolerance/);
  });
});

describe("pdf applicant fields", () => {
  it("maps the PDF headers and keeps a blank score empty", () => {
    expect(suggestField("score")).toBe("hand_score");
    expect(suggestField("emails")).toBe("emails");
    expect(suggestField("year_or_grad")).toBe("year_or_grad");
    expect(parseHandScore("")).toEqual({ handScore: null, error: null });
    expect(parseHandScore("4").handScore).toBe(4);
    expect(parseHandScore("6").error).toMatch(/1 to 5/);
    expect(parseHandScore("3.5").error).toMatch(/1 to 5/);
    expect(parseAppliedDate("12/10/2024").appliedDate).toBe("2024-12-10");
    expect(parseAppliedDate("2024-12-10").appliedDate).toBe("2024-12-10");
    expect(parseAppliedDate("2/31/2024").error).toMatch(/not a real date/);
    expect(parseEmailList("A@Example.com, a@example.com; b@example.com c@example.com")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
  });

  it("reports a bad score as a row error and still reads a quoted multiline email", () => {
    const table = parseCsv(
      [
        "score,name,emails,email_text",
        '9,Sample Applicant,one@example.com,"Line one',
        'Line two"',
        "3,Other Person,two@example.com,Short note",
      ].join("\n"),
    );
    const mapped = mapCsvRows({
      headers: table.headers,
      rows: table.rows,
      mapping: { score: "hand_score", name: "name", emails: "emails", email_text: "email_text" },
    });
    const checked = partitionImportRows(mapped);
    expect(checked.errors[0]).toMatch(/one@example.com: score must be an integer/);
    expect(checked.valid).toHaveLength(1);
    expect(checked.valid[0].emailText).toBe("Short note");
    expect(mapped[0].emailText).toBe("Line one\nLine two");
    expect(mapped[0].email).toBe("one@example.com");
  });
});

describe("csv dedupe", () => {
  it("collapses duplicate emails and keeps the latest non-empty values", () => {
    const table = parseCsv(
      [
        "name,email,school,us_based",
        "First,dup@example.com,Old School,yes",
        "Second,dup@example.com,New School,",
        ",missing@example.com,School,yes",
        "Other,other@example.com,State College,no",
      ].join("\n"),
    );
    expect(suggestField("Email Address")).toBe("email");
    const mapped = mapCsvRows({
      headers: table.headers,
      rows: table.rows,
      mapping: { name: "name", email: "email", school: "school", us_based: "us_based" },
    });
    const result = dedupeApplicants(mapped);
    expect(result.rows).toHaveLength(2);
    expect(result.duplicateEmails).toEqual(["dup@example.com"]);
    expect(result.skipped).toBe(1);
    expect(result.rows[0]).toMatchObject({
      name: "Second",
      email: "dup@example.com",
      school: "New School",
      usBased: true,
    });
  });

  it("keeps a row with no email and collapses the same name and applied date", () => {
    const table = parseCsv(
      [
        "name,emails,applied_date,based_in,us_based,resume_attached",
        "Ada Lovelace,,2026-08-26,London,no,Yes (opened)",
        "Ada Lovelace,,2026-08-26,London,no,Yes (opened)",
        "Grace Hopper,,2026-08-26,USA,,Drive link only",
        "Grace Hopper,,2026-09-01,Toronto,unknown,No (offered to send)",
      ].join("\n"),
    );
    const mapped = mapCsvRows({
      headers: table.headers,
      rows: table.rows,
      mapping: Object.fromEntries(table.headers.map((header) => [header, header])),
    });
    expect(mapped[0].email).toBeNull();
    expect(mapped[0].resumeAttached).toBe("Yes (opened)");
    expect(mapped[0].usBased).toBe(false);
    expect(mapped[2].usBased).toBe(true);
    expect(mapped[3].usBased).toBeNull();
    const result = dedupeApplicants(mapped);
    expect(result.skipped).toBe(0);
    expect(result.rows).toHaveLength(3);
    expect(result.duplicateEmails).toEqual(["Ada Lovelace (2026-08-26)"]);
    expect(applicantDedupeKey(result.rows[0])).toBe("name:ada lovelace|2026-08-26");
    expect(inferUsBased("Austin, TX")).toBe(true);
    expect(inferUsBased("Canada")).toBe(false);
    expect(inferUsBased("Somewhere")).toBeNull();
  });
});
