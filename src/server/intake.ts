import { and, eq, isNull, sql } from "drizzle-orm";

import type { DatabaseTransaction } from "@/db";
import { getDb } from "@/db";
import { activities, applicants, applications, positions, stages } from "@/db/schema";
import { validateApplicantUpload } from "@/lib/documents";
import { mapFieldMap, resolveStoredUsBased, type MappedApplicant } from "@/lib/map-answers";
import { downloadResume, extractResumeText, sanitizeFilename } from "@/lib/resume";
import { insertApplicantDocument } from "@/server/document-storage";
import { evaluateRequirements, type ScoringConfig } from "@/lib/scoring";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeFireEmailEvent } from "@/server/email";
import { copyPositionOwner } from "@/server/position-alert";

export type FormbricksPayload = {
  event?: string;
  webhookId?: string;
  data?: {
    id?: string;
    surveyId?: string;
    finished?: boolean;
    data?: Record<string, unknown>;
    dataByQuestionCode?: Record<string, unknown>;
    [key: string]: unknown;
  };
};

export type IntakeResult = {
  ok: true;
  duplicate: boolean;
  applicationId: string;
  applicantId: string;
};

type ResumeFile = { filename: string; bytes: Buffer; contentType: string };

export type IntakeDeps = {
  download: (url: string) => Promise<ResumeFile>;
  upload: (path: string, bytes: Buffer, contentType: string) => Promise<void>;
};

const defaultDeps: IntakeDeps = {
  download: downloadResume,
  upload: async (path, bytes, contentType) => {
    const supabase = createAdminClient();
    const { error } = await supabase.storage.from("resumes").upload(path, bytes, {
      contentType,
      upsert: true,
    });
    if (error) throw new Error(error.message);
  },
};

export async function processIntake(
  payload: FormbricksPayload,
  deps: IntakeDeps = defaultDeps,
  options?: { positionId?: string; fieldMap?: Record<string, string> },
): Promise<IntakeResult> {
  if (payload.event !== "responseFinished") {
    throw new IntakeError(200, "Ignored event");
  }
  const responseId = payload.data?.id;
  if (!responseId) throw new IntakeError(422, "Response id is missing");
  const answers = payload.data?.data ?? {};
  const byCode = payload.data?.dataByQuestionCode;

  const result = await getDb().transaction(async (tx) => {
    const existing = await tx
      .select({ id: applications.id, applicantId: applications.applicantId, resumePath: applicants.resumePath })
      .from(applications)
      .innerJoin(applicants, eq(applications.applicantId, applicants.id))
      .where(eq(applications.formbricksResponseId, responseId))
      .limit(1);

    if (existing[0]) {
      if (!existing[0].resumePath) {
        const position = await findPositionForPayload(tx, payload, null);
        if (position) {
          const mapped = mapFieldMap({ fieldMap: options?.fieldMap ?? position.fieldMap ?? {}, data: answers, dataByQuestionCode: byCode });
          await copyResume(tx, deps, existing[0].applicantId, existing[0].id, mapped);
        }
      }
      return {
        ok: true as const,
        duplicate: true,
        applicationId: existing[0].id,
        applicantId: existing[0].applicantId,
      };
    }

    const surveyId = payload.data?.surveyId ?? null;
    const mappedPreview = mapFieldMap({ fieldMap: {}, data: answers, dataByQuestionCode: byCode });
    const position = options?.positionId
      ? (await tx.select().from(positions).where(eq(positions.id, options.positionId)).limit(1))[0]
      : await findPositionForPayload(tx, payload, mappedPreview.positionSlug);
    if (!position) {
      throw new IntakeError(422, "No position matches this response");
    }

    const mapped = mapFieldMap({
      fieldMap: options?.fieldMap ?? position.fieldMap ?? {},
      data: answers,
      dataByQuestionCode: byCode,
    });
    if (!mapped.email) throw new IntakeError(422, "Response has no email");

    const applicantId = (await upsertApplicant(tx, mapped, "form")).id;
    const [savedApplicant] = await tx
      .select({ usBased: applicants.usBased })
      .from(applicants)
      .where(eq(applicants.id, applicantId))
      .limit(1);
    const requirements = evaluateRequirements({
      usBased: savedApplicant?.usBased ?? null,
      config: position.scoringConfig,
    });
    const stageId = await newStageId(tx);

    const alreadyApplied = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.applicantId, applicantId), eq(applications.positionId, position.id)))
      .limit(1);

    if (alreadyApplied[0]) {
      await tx.insert(activities).values({
        applicationId: alreadyApplied[0].id,
        actor: "system",
        type: "note",
        body: "Another Formbricks response arrived for this application. The original application was kept.",
        metadata: { responseId },
      });
      return {
        ok: true as const,
        duplicate: true,
        applicationId: alreadyApplied[0].id,
        applicantId,
      };
    }

    let applicationId: string;
    await tx.execute(sql`savepoint application_insert`);
    try {
      const [created] = await tx
        .insert(applications)
        .values({
          applicantId,
          positionId: position.id,
          formbricksResponseId: responseId,
          answers: mapped.answers,
          rawResponse: payload,
          stageId,
          meetsRequirements: requirements.meets,
          requirementReasons: requirements.reasons,
        })
        .returning({ id: applications.id });
      applicationId = created.id;
      await tx.execute(sql`release savepoint application_insert`);
    } catch (error) {
      await tx.execute(sql`rollback to savepoint application_insert`);
      const again = await tx
        .select({ id: applications.id, applicantId: applications.applicantId })
        .from(applications)
        .where(eq(applications.formbricksResponseId, responseId))
        .limit(1);
      if (again[0]) {
        return {
          ok: true as const,
          duplicate: true,
          applicationId: again[0].id,
          applicantId: again[0].applicantId,
        };
      }
      throw error;
    }

    await tx.insert(activities).values({
      applicationId,
      actor: "system",
      type: "note",
      body: options?.positionId ? "Application received from the position form." : "Application received from Formbricks.",
      metadata: { responseId, surveyId },
    });

    await copyResume(tx, deps, applicantId, applicationId, mapped);
    return { ok: true as const, duplicate: false, applicationId, applicantId };
  });

  if (!result.duplicate) {
    await safeFireEmailEvent("form_submitted", result.applicationId);
    try {
      await copyPositionOwner(result.applicationId);
    } catch (error) {
      console.error(
        `Could not copy the position owner for ${result.applicationId}: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
  }
  return result;
}

async function findPositionForPayload(
  tx: DatabaseTransaction,
  payload: FormbricksPayload,
  slugHint: string | null,
) {
  const answers = payload.data?.data ?? {};
  const byCode = payload.data?.dataByQuestionCode;
  const hidden = typeof answers.position_slug === "string" ? answers.position_slug : null;
  const slug = slugHint || hidden || (typeof byCode?.position_slug === "string" ? byCode.position_slug : null);
  if (slug) {
    const [bySlug] = await tx.select().from(positions).where(eq(positions.slug, slug)).limit(1);
    if (bySlug) return bySlug;
  }
  const surveyId = payload.data?.surveyId;
  if (surveyId) {
    const [byForm] = await tx
      .select()
      .from(positions)
      .where(eq(positions.formbricksFormId, surveyId))
      .limit(1);
    if (byForm) return byForm;
  }
  return null;
}

export async function findApplicantMatch(
  tx: DatabaseTransaction,
  mapped: Pick<MappedApplicant, "email" | "name" | "appliedDate">,
) {
  const email = mapped.email?.trim().toLowerCase() || null;
  if (email) {
    const [byEmail] = await tx.select().from(applicants).where(eq(applicants.email, email)).limit(1);
    if (byEmail) return byEmail;
  }
  const name = mapped.name?.trim().toLowerCase() ?? "";
  if (!name) return null;
  const dateMatch = mapped.appliedDate ? eq(applicants.appliedDate, mapped.appliedDate) : isNull(applicants.appliedDate);
  const matches = await tx
    .select()
    .from(applicants)
    .where(and(sql`lower(btrim(${applicants.name})) = ${name}`, dateMatch));
  if (!matches.length) return null;
  return matches.find((row) => row.email == null) ?? (email ? null : matches[0]);
}

export async function upsertApplicant(
  tx: DatabaseTransaction,
  mapped: MappedApplicant,
  source: "form" | "csv_import" | "email",
) {
  const email = mapped.email?.trim().toLowerCase() || null;
  const existing = await findApplicantMatch(tx, mapped);
  if (!existing) {
    const [created] = await tx
      .insert(applicants)
      .values({
        name: mapped.name?.trim() || "Unknown applicant",
        email,
        phone: mapped.phone,
        school: mapped.school,
        gradDate: mapped.gradDate,
        city: mapped.city,
        state: mapped.state,
        usBased: mapped.usBasedProvided === "absent" ? null : mapped.usBased,
        source,
        githubUrl: mapped.githubUrl,
        linkedinUrl: mapped.linkedinUrl,
        portfolioUrl: mapped.portfolioUrl,
        handScore: mapped.handScore,
        yearOrGrad: mapped.yearOrGrad,
        major: mapped.major,
        basedIn: mapped.basedIn,
        keySkills: mapped.keySkills,
        notableWork: mapped.notableWork,
        resumeAttached: mapped.resumeAttached,
        whyThisScore: mapped.whyThisScore,
        appliedDate: mapped.appliedDate,
        emails: emailsToStore(email, mapped.emails),
        url1: mapped.url1,
        url2: mapped.url2,
        url3: mapped.url3,
        emailText: mapped.emailText,
      })
      .returning({ id: applicants.id });
    return { id: created.id, created: true };
  }

  await tx
    .update(applicants)
    .set({
      name: mapped.name?.trim() || existing.name,
      email: existing.email ?? email,
      phone: mapped.phone ?? existing.phone,
      school: mapped.school ?? existing.school,
      gradDate: mapped.gradDate ?? existing.gradDate,
      city: mapped.locationFromBasedIn ? (existing.city ?? mapped.city) : (mapped.city ?? existing.city),
      state: mapped.locationFromBasedIn ? (existing.state ?? mapped.state) : (mapped.state ?? existing.state),
      usBased: resolveStoredUsBased(existing.usBased, mapped),
      githubUrl: mapped.githubUrl ?? existing.githubUrl,
      linkedinUrl: mapped.linkedinUrl ?? existing.linkedinUrl,
      portfolioUrl: mapped.portfolioUrl ?? existing.portfolioUrl,
      handScore: mapped.handScore ?? existing.handScore,
      yearOrGrad: mapped.yearOrGrad ?? existing.yearOrGrad,
      major: mapped.major ?? existing.major,
      basedIn: mapped.basedIn ?? existing.basedIn,
      keySkills: mapped.keySkills ?? existing.keySkills,
      notableWork: mapped.notableWork ?? existing.notableWork,
      resumeAttached: mapped.resumeAttached ?? existing.resumeAttached,
      whyThisScore: mapped.whyThisScore ?? existing.whyThisScore,
      appliedDate: mapped.appliedDate ?? existing.appliedDate,
      emails: mapped.emails.length ? emailsToStore(existing.email ?? email, mapped.emails) : existing.emails,
      url1: mapped.url1 ?? existing.url1,
      url2: mapped.url2 ?? existing.url2,
      url3: mapped.url3 ?? existing.url3,
      emailText: mapped.emailText ?? existing.emailText,
    })
    .where(eq(applicants.id, existing.id));
  return { id: existing.id, created: false };
}

function emailsToStore(primary: string | null, listed: string[]) {
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const email of [primary, ...listed]) {
    const normalized = email?.trim().toLowerCase() ?? "";
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    emails.push(normalized);
  }
  return emails.length ? emails : null;
}

async function newStageId(tx: DatabaseTransaction) {
  const [stage] = await tx.select({ id: stages.id }).from(stages).where(eq(stages.key, "new")).limit(1);
  if (!stage) throw new IntakeError(500, "The New stage is missing");
  return stage.id;
}

async function copyResume(
  tx: DatabaseTransaction,
  deps: IntakeDeps,
  applicantId: string,
  applicationId: string,
  mapped: MappedApplicant,
) {
  for (const url of mapped.resumeUrls) {
    try {
      const file = await deps.download(url);
      const checked = validateApplicantUpload({
        filename: file.filename,
        declaredMime: file.contentType,
        bytes: file.bytes,
        docType: "resume",
      });
      if (!checked.ok) {
        await recordDocumentActivity(tx, applicationId, `Resume file was not saved. ${checked.error}`);
        continue;
      }
      const filename = sanitizeFilename(checked.filename);
      const path = `applicants/${applicantId}/${filename}`;
      await deps.upload(path, file.bytes, checked.mimeType);
      const text = await extractResumeText(filename, file.bytes);
      await tx
        .update(applicants)
        .set({ resumePath: path, resumeFilename: filename, resumeText: text || null })
        .where(eq(applicants.id, applicantId));
      await tx.execute(sql`savepoint applicant_document`);
      try {
        await insertApplicantDocument(tx, {
          applicantId,
          filename,
          mimeType: checked.mimeType,
          bytes: file.bytes,
          docType: "resume",
          source: "formbricks",
          uploadedBy: null,
          extractedText: text || null,
        });
        await tx.execute(sql`release savepoint applicant_document`);
      } catch (error) {
        await tx.execute(sql`rollback to savepoint applicant_document`);
        console.error("Applicant document copy failed");
        await recordDocumentActivity(
          tx,
          applicationId,
          `The resume file could not be stored with the applicant documents. ${safeError(error)}`,
        );
      }
    } catch (error) {
      console.error("Resume copy failed");
      await recordDocumentActivity(
        tx,
        applicationId,
        `Resume file could not be downloaded. The applicant was kept. ${safeError(error)}`,
      );
    }
  }
}

async function recordDocumentActivity(tx: DatabaseTransaction, applicationId: string, body: string) {
  await tx.execute(sql`savepoint document_log`);
  try {
    await tx.insert(activities).values({
      applicationId,
      actor: "system",
      type: "document",
      body,
    });
    await tx.execute(sql`release savepoint document_log`);
  } catch {
    await tx.execute(sql`rollback to savepoint document_log`);
    console.error("Could not log the document activity");
  }
}

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  if (/service_role|eyJ|supabase/i.test(message)) return "Storage request failed.";
  return message.slice(0, 180);
}

export class IntakeError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function asScoringConfig(value: unknown): ScoringConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as ScoringConfig;
}
