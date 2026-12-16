import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import type { ScoringConfig } from "@/lib/scoring";
import type { FactorDef, RubricRules } from "@/lib/rubric";
import type { ScoreSnapshot } from "@/lib/rubric-score";

/**
 * Query mirror of supabase/migrations. Deploys use those SQL files, not Drizzle Kit.
 */

export const admins = pgTable("admins", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const stages = pgTable("stages", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  sortOrder: integer("sort_order").notNull().unique(),
  staleAfterDays: integer("stale_after_days"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tracks = pgTable("tracks", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const positions = pgTable("positions", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  track: text("track")
    .notNull()
    .references(() => tracks.slug),
  description: text("description").notNull().default(""),
  locationNote: text("location_note"),
  startDate: date("start_date"),
  length: text("length"),
  status: text("status").notNull().default("draft"),
  employmentType: text("employment_type").notNull().default("intern"),
  formbricksFormId: text("formbricks_form_id"),
  publicUrl: text("public_url"),
  fieldMap: jsonb("field_map").$type<Record<string, string>>().notNull().default({}),
  scoringConfig: jsonb("scoring_config").$type<ScoringConfig>().notNull().default({}),
  createdBy: uuid("created_by").references(() => admins.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const forms = pgTable("forms", {
  id: uuid("id").primaryKey().defaultRandom(),
  positionId: uuid("position_id")
    .notNull()
    .references(() => positions.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  intro: text("intro"),
  status: text("status").notNull().default("draft"),
  publicSlug: text("public_slug").notNull().unique(),
  createdBy: uuid("created_by").references(() => admins.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rubrics = pgTable("rubrics", {
  id: uuid("id").primaryKey().defaultRandom(),
  positionId: uuid("position_id")
    .notNull()
    .references(() => positions.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  title: text("title").notNull(),
  status: text("status").notNull().default("draft"),
  rules: jsonb("rules").$type<RubricRules>().notNull(),
  copiedFromId: uuid("copied_from_id"),
  createdBy: uuid("created_by").references(() => admins.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rubricFactors = pgTable("rubric_factors", {
  id: uuid("id").primaryKey().defaultRandom(),
  rubricId: uuid("rubric_id")
    .notNull()
    .references(() => rubrics.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull(),
  key: text("key").notNull(),
  name: text("name").notNull(),
  maxPoints: integer("max_points").notNull(),
  whyItMatters: text("why_it_matters").notNull().default(""),
  style: text("style").notNull(),
  definition: jsonb("definition").$type<Partial<FactorDef>>().notNull().default({}),
});

export const formFields = pgTable("form_fields", {
  id: uuid("id").primaryKey().defaultRandom(),
  formId: uuid("form_id")
    .notNull()
    .references(() => forms.id, { onDelete: "cascade" }),
  sortOrder: integer("sort_order").notNull(),
  key: text("key").notNull(),
  label: text("label").notNull(),
  helpText: text("help_text"),
  fieldType: text("field_type").notNull(),
  required: boolean("required").notNull().default(false),
  options: jsonb("options").$type<string[] | null>(),
  mapsTo: text("maps_to"),
});

export const applicants = pgTable(
  "applicants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").unique(),
    phone: text("phone"),
    school: text("school"),
    gradDate: text("grad_date"),
    city: text("city"),
    state: text("state"),
    usBased: boolean("us_based"),
    source: text("source").notNull(),
    resumePath: text("resume_path"),
    resumeFilename: text("resume_filename"),
    resumeText: text("resume_text"),
    githubUrl: text("github_url"),
    linkedinUrl: text("linkedin_url"),
    portfolioUrl: text("portfolio_url"),
    handScore: integer("hand_score"),
    yearOrGrad: text("year_or_grad"),
    major: text("major"),
    basedIn: text("based_in"),
    keySkills: text("key_skills"),
    notableWork: text("notable_work"),
    resumeAttached: text("resume_attached"),
    whyThisScore: text("why_this_score"),
    appliedDate: date("applied_date"),
    emails: text("emails").array(),
    url1: text("url_1"),
    url2: text("url_2"),
    url3: text("url_3"),
    emailText: text("email_text"),
    nextStep: text("next_step"),
    nextStepDue: date("next_step_due"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("applicants_name_idx").on(table.name)],
);

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicantId: uuid("applicant_id")
      .notNull()
      .references(() => applicants.id, { onDelete: "cascade" }),
    positionId: uuid("position_id")
      .notNull()
      .references(() => positions.id, { onDelete: "cascade" }),
    formbricksResponseId: text("formbricks_response_id").unique(),
    answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
    rawResponse: jsonb("raw_response"),
    stageId: uuid("stage_id")
      .notNull()
      .references(() => stages.id),
    ownerAdminId: uuid("owner_admin_id").references(() => admins.id, { onDelete: "set null" }),
    autoScore: numeric("auto_score"),
    reviewerScore: numeric("reviewer_score"),
    totalScore: numeric("total_score"),
    scoreTier: text("score_tier"),
    rubricId: uuid("rubric_id").references(() => rubrics.id, { onDelete: "set null" }),
    scoreBreakdown: jsonb("score_breakdown").$type<ScoreSnapshot | unknown[]>().notNull().default([]),
    meetsRequirements: boolean("meets_requirements").notNull().default(true),
    requirementReasons: jsonb("requirement_reasons").$type<string[]>().notNull().default([]),
    stageEnteredAt: timestamp("stage_entered_at", { withTimezone: true }).notNull().defaultNow(),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("applications_applicant_position_unique").on(table.applicantId, table.positionId),
    index("applications_position_id_idx").on(table.positionId),
    index("applications_stage_id_idx").on(table.stageId),
    index("applications_owner_admin_id_idx").on(table.ownerAdminId),
    index("applications_last_activity_at_idx").on(table.lastActivityAt),
    index("applications_meets_requirements_idx").on(table.meetsRequirements),
  ],
);

export const importRuns = pgTable("import_runs", {
  id: text("id").primaryKey(),
  adminId: uuid("admin_id").references(() => admins.id, { onDelete: "set null" }),
  adminEmail: text("admin_email"),
  fileName: text("file_name"),
  rowCount: integer("row_count").notNull(),
  counts: jsonb("counts").$type<{ created: number; updated: number; skipped: number; error: number }>().notNull(),
  errors: jsonb("errors").$type<{ row: number; field: string; reason: string }[]>().notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }).notNull(),
});

export const applicantDocuments = pgTable(
  "applicant_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicantId: uuid("applicant_id")
      .notNull()
      .references(() => applicants.id, { onDelete: "cascade" }),
    filePath: text("file_path").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    docType: text("doc_type").notNull(),
    source: text("source").notNull(),
    uploadedBy: uuid("uploaded_by").references(() => admins.id, { onDelete: "set null" }),
    extractedText: text("extracted_text"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("applicant_documents_applicant_id_idx").on(table.applicantId)],
);

export const scorecards = pgTable("scorecards", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id")
    .notNull()
    .references(() => applications.id, { onDelete: "cascade" }),
  adminId: uuid("admin_id").references(() => admins.id, { onDelete: "set null" }),
  stageId: uuid("stage_id").references(() => stages.id, { onDelete: "set null" }),
  scores: jsonb("scores").$type<Record<string, unknown>>().notNull().default({}),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    adminId: uuid("admin_id").references(() => admins.id, { onDelete: "set null" }),
    actor: text("actor").notNull().default("system"),
    type: text("type").notNull(),
    body: text("body").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("activities_application_id_idx").on(table.applicationId, table.createdAt)],
);

export const emailTemplates = pgTable("email_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  audience: text("audience").notNull().default("applicant"),
  active: boolean("active").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emailRules = pgTable("email_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  templateId: uuid("template_id")
    .notNull()
    .references(() => emailTemplates.id, { onDelete: "cascade" }),
  event: text("event").notNull(),
  stageId: uuid("stage_id").references(() => stages.id, { onDelete: "set null" }),
  trackSlug: text("track_slug"),
  active: boolean("active").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emailLogs = pgTable("email_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
  adminId: uuid("admin_id").references(() => admins.id, { onDelete: "set null" }),
  templateKey: text("template_key").notNull(),
  toAddress: text("to_address").notNull(),
  status: text("status").notNull(),
  error: text("error"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const schema = {
  admins,
  stages,
  tracks,
  positions,
  forms,
  formFields,
  rubrics,
  rubricFactors,
  applicants,
  applicantDocuments,
  importRuns,
  applications,
  scorecards,
  activities,
  emailTemplates,
  emailRules,
  emailLogs,
  appSettings,
};
