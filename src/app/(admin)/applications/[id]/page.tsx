import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { eq, inArray } from "drizzle-orm";

import { ApplicantDocuments } from "@/components/applicant-documents";
import { ApplicantHighlights } from "@/components/applicant-highlights";
import { DisclosureCard } from "@/components/disclosure-card";
import { RescoreButton, WhatToDoCard } from "@/components/what-to-do-card";
import { ScoreCard } from "@/components/score-card";
import { StageTimeline } from "@/components/stage-timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { getDb } from "@/db";
import { admins, emailTemplates } from "@/db/schema";
import { firstNameFrom, renderTemplate } from "@/lib/email";
import { emailCopyText, gmailComposeLink } from "@/lib/gmail-compose";
import { displayNextStep } from "@/lib/in-process";
import { OwnerSelect } from "@/components/owner-select";
import { readSnapshot } from "@/lib/rubric-score";
import { INVITATION_BODY, INVITATION_SUBJECT } from "@/lib/stage-next";
import { DECLINE_BODY, DECLINE_SUBJECT, whatToDo } from "@/lib/what-to-do";
import { STAGE_LABELS } from "@/lib/stage-timeline";
import { addNoteAction, assignOwnerAction, updateNextStepAction } from "@/server/actions";
import { getCurrentAdmin } from "@/server/auth";
import { getApplicationDetail, listActiveAdmins, listStages } from "@/server/queries";
import { scoringAiStatus } from "@/server/scoring-ai";
import { editableRubric, listPositionRubrics } from "@/server/rubric-store";
import { displayAnswer, fieldLabel, formatWhen, requirementText, requirementVariant } from "@/lib/utils";
import { workLinksFrom } from "@/lib/work-links";

export const maxDuration = 120;

export default function ApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ documentError?: string; saved?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading applicant…</p>}>
      <ApplicationContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ApplicationContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ documentError?: string; saved?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const detail = await getApplicationDetail(id);
  if (!detail) notFound();
  const [stageList, adminList, positionRubrics, aiStatus] = await Promise.all([
    listStages(),
    listActiveAdmins(),
    listPositionRubrics(detail.position.id),
    scoringAiStatus(),
  ]);
  const snapshot = readSnapshot(detail.application.scoreBreakdown);
  const rubric =
    positionRubrics.find((item) => item.id === detail.application.rubricId) ?? (await editableRubric(positionRubrics));
  const { applicant, application, position, stage, ownerName, timeline } = detail;
  const current = await getCurrentAdmin();
  const db = getDb();
  const ownerEmail = application.ownerAdminId
    ? (await db.select({ email: admins.email }).from(admins).where(eq(admins.id, application.ownerAdminId)).limit(1))[0]?.email
    : null;
  const templates = await db
    .select()
    .from(emailTemplates)
    .where(inArray(emailTemplates.key, ["invitation_to_meet", "application_declined"]));
  const invitation = templates.find((item) => item.key === "invitation_to_meet");
  const declined = templates.find((item) => item.key === "application_declined");
  const decision = whatToDo(stage.key);
  const senderEmail = ownerEmail || current.email || "";
  const senderName = ownerName || current.admin?.name || "";
  const mergeValues = {
    first_name: firstNameFrom(applicant.name),
    position_title: position.title,
    owner_name: senderName,
    applicant_name: applicant.name,
  };
  const inviteSubject = renderTemplate(invitation?.subject || INVITATION_SUBJECT, mergeValues);
  const inviteBody = renderTemplate(invitation?.body || INVITATION_BODY, mergeValues);
  const declineSubject = renderTemplate(declined?.subject || DECLINE_SUBJECT, mergeValues);
  const declineBody = renderTemplate(declined?.body || DECLINE_BODY, mergeValues);
  const invite = applicant.email
    ? gmailComposeLink({ ownerEmail: senderEmail, to: applicant.email, subject: inviteSubject, body: inviteBody })
    : null;
  const declineEmail = applicant.email
    ? gmailComposeLink({ ownerEmail: senderEmail, to: applicant.email, subject: declineSubject, body: declineBody })
    : null;
  const reachedEntry = timeline.find((item) => {
    const toStage = typeof item.metadata?.toStage === "string" ? item.metadata.toStage : null;
    return item.type === "stage_change" && toStage === stage.key;
  });
  const links = workLinksFrom({
    githubUrl: applicant.githubUrl,
    linkedinUrl: applicant.linkedinUrl,
    portfolioUrl: applicant.portfolioUrl,
    extraUrls: [applicant.url1, applicant.url2, applicant.url3],
    answers: application.answers,
    materials: applicant.resumeText,
  });
  const primaryResumeDoc = applicant.resumePath ? null : (detail.documents.find((document) => document.docType === "resume") ?? null);
  const otherDocuments = detail.documents.filter((document) => document.id !== primaryResumeDoc?.id);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{applicant.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="accent">{STAGE_LABELS[stage.key] ?? stage.label}</Badge>
            <span className="text-muted">To do: {decision.todo}</span>
          </p>
          <p className="mt-2 text-sm text-muted">
            <Link href={`/positions/${position.slug}`}>{position.title}</Link>
            {applicant.email ? <span> · {applicant.email}</span> : <span> · No email on file</span>}
          </p>
        </div>
        <RequirementBadge meets={application.meetsRequirements} reasons={application.requirementReasons ?? []} />
      </header>

      <div className="space-y-4">
        <div className="overflow-x-auto">
          <h2 className="sr-only">Stage</h2>
          <StageTimeline stageKey={stage.key} history={timeline} />
        </div>
        <WhatToDoCard
          aiConfigured={aiStatus.available}
          applicationId={application.id}
          copyText={applicant.email ? emailCopyText(inviteSubject, inviteBody) : null}
          decision={decision}
          declineEmail={declineEmail}
          invite={invite}
          reachedOn={decision.terminal ? formatWhen(reachedEntry?.createdAt ?? application.stageEnteredAt) : null}
          rubricId={rubric?.id ?? null}
          scored={Boolean(snapshot)}
          stageId={application.stageId}
          stages={stageList.map((item) => ({ id: item.id, label: STAGE_LABELS[item.key] ?? item.label }))}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="space-y-3">
          <ApplicantHighlights
            aside={rubric && aiStatus.available ? <RescoreButton applicationId={application.id} rubricId={rubric.id} scored={Boolean(snapshot)} /> : null}
            links={links}
            rules={rubric?.rules ?? null}
            scoring={<ScoreCard aiConfigured={aiStatus.available} applicationId={application.id} rubric={rubric} snapshot={snapshot} />}
            snapshot={snapshot}
            usBased={applicant.usBased}
          />
          <DisclosureCard
            title="Form answers"
            preview={
              <p className="text-sm text-muted">
                {applicant.phone || "No phone"} · {applicant.email || "No email"}
              </p>
            }
          >
            {Object.keys(application.answers ?? {}).length === 0 ? (
              <p className="text-sm text-muted">No form answers stored.</p>
            ) : (
              <dl className="grid gap-3 sm:grid-cols-2">
                {Object.entries(application.answers).map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-xs tracking-wide text-muted uppercase">{fieldLabel(key)}</dt>
                    <dd className="text-sm">{displayAnswer(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </DisclosureCard>
          <DisclosureCard
            title="Documents"
            preview={
              applicant.resumePath ? (
                <p className="text-sm">
                  <a className="underline" href={`/api/applications/${application.id}/resume`} target="_blank" rel="noreferrer">
                    Open {applicant.resumeFilename ?? "resume"}
                  </a>
                  <a className="ml-3 underline" href={`/api/applications/${application.id}/resume?download=1`}>
                    Download
                  </a>
                </p>
              ) : primaryResumeDoc ? (
                <p className="text-sm">
                  <a className="underline" href={`/api/documents/${primaryResumeDoc.id}`} target="_blank" rel="noreferrer">
                    Open {primaryResumeDoc.fileName}
                  </a>
                  <a className="ml-3 underline" href={`/api/documents/${primaryResumeDoc.id}?download=1`}>
                    Download
                  </a>
                </p>
              ) : (
                <p className="text-sm text-muted">No resume file</p>
              )
            }
          >
            <ApplicantDocuments
              applicationId={application.id}
              deleteError={query.documentError === "delete"}
              emptyLabel="No other files."
              documents={otherDocuments.map((document) => ({
                ...document,
                createdAt: document.createdAt.toISOString(),
              }))}
            />
          </DisclosureCard>
        </div>

        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <div>
              <h2 className="font-semibold">Next step</h2>
              <p className="mt-1 text-sm">{displayNextStep(stage.key)}</p>
            </div>
            {applicant.nextStep?.trim() || applicant.nextStepDue ? (
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs tracking-wide text-muted uppercase">Reminder</p>
                  <p className="text-sm">{applicant.nextStep?.trim() || "Reminder"}</p>
                  {applicant.nextStepDue ? <p className="text-xs text-muted">{applicant.nextStepDue}</p> : null}
                </div>
                <form action={updateNextStepAction.bind(null, application.id)}>
                  <input name="nextStep" type="hidden" value="" />
                  <input name="nextStepDue" type="hidden" value="" />
                  <Button className="h-9 rounded-[4px] px-2" type="submit" variant="ghost" aria-label="Clear reminder">
                    ×
                  </Button>
                </form>
              </div>
            ) : (
              <details>
                <summary className="cursor-pointer text-sm text-muted">+ Add reminder</summary>
                <form action={updateNextStepAction.bind(null, application.id)} className="mt-2 space-y-2">
                  <input
                    name="nextStep"
                    aria-label="Reminder"
                    placeholder="Call Friday"
                    className="h-9 w-full rounded-[4px] border border-border bg-white px-3 text-sm"
                  />
                  <input
                    name="nextStepDue"
                    aria-label="Reminder due date"
                    type="date"
                    className="h-9 w-full rounded-[4px] border border-border bg-white px-3 text-sm"
                  />
                  <Button className="h-9 rounded-[4px]" type="submit" variant="outline">
                    Save reminder
                  </Button>
                </form>
              </details>
            )}
            <div>
              <h2 className="font-semibold">Owner</h2>
              <div className="mt-2">
                <OwnerSelect
                  action={assignOwnerAction.bind(null, application.id)}
                  admins={adminList.map((admin) => ({ id: admin.id, name: admin.name }))}
                  ownerId={application.ownerAdminId}
                  saved={query.saved === "owner"}
                />
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <h2 className="font-semibold">Note</h2>
            <form action={addNoteAction.bind(null, application.id)} className="mt-2 space-y-2">
              <Textarea name="body" placeholder="What happened?" required />
              <Button className="h-9 rounded-[4px]" type="submit" variant="outline">
                Add note
              </Button>
            </form>
          </Card>
          <Card className="p-4">
            <h2 className="font-semibold">Activity</h2>
            <ol className="mt-3 space-y-3">
              {timeline.length === 0 ? <li className="text-sm text-muted">No activity yet.</li> : null}
              {timeline.slice(0, 3).map((item) => (
                <ActivityItem key={item.id} item={item} />
              ))}
            </ol>
            {timeline.length > 3 ? (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-muted">Show all</summary>
                <ol className="mt-3 space-y-3">
                  {timeline.slice(3).map((item) => (
                    <ActivityItem key={item.id} item={item} />
                  ))}
                </ol>
              </details>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}

function ActivityItem({
  item,
}: {
  item: { id: string; createdAt: Date; type: string; adminName: string | null; actor: string; body: string };
}) {
  return (
    <li className="border-l-2 border-[#d7e6e4] pl-3">
      <p className="text-xs text-muted">
        {formatWhen(item.createdAt)} · {item.type.replaceAll("_", " ")} · {item.adminName ?? item.actor}
      </p>
      <p className="text-sm">{item.body}</p>
    </li>
  );
}

function RequirementBadge({ meets, reasons }: { meets: boolean; reasons: string[] }) {
  if (meets) return null;
  return (
    <Badge title={reasons.join("; ")} variant={requirementVariant(reasons)}>
      {requirementText(reasons)}
    </Badge>
  );
}
