import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { eq } from "drizzle-orm";

import { ApplicantActions } from "@/components/applicant-actions";
import { ApplicantDocuments } from "@/components/applicant-documents";
import { ApplicantHighlights } from "@/components/applicant-highlights";
import { DisclosureCard } from "@/components/disclosure-card";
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
import { readSnapshot } from "@/lib/rubric-score";
import { INVITATION_BODY, INVITATION_SUBJECT, nextPipelineStep, stageActionFor } from "@/lib/stage-next";
import { STAGE_LABELS } from "@/lib/stage-timeline";
import { addNoteAction, assignOwnerAction, changeStageAction, updateNextStepAction } from "@/server/actions";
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
  searchParams: Promise<{ documentError?: string }>;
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
  searchParams: Promise<{ documentError?: string }>;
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
  const [template] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, "invitation_to_meet")).limit(1);
  const action = stageActionFor(stage.key);
  const nextStep = nextPipelineStep(stage.key);
  const senderEmail = ownerEmail || current.email || "";
  const senderName = ownerName || current.admin?.name || "";
  const subject = renderTemplate(template?.subject || INVITATION_SUBJECT, {
    first_name: firstNameFrom(applicant.name),
    position_title: position.title,
    owner_name: senderName,
    applicant_name: applicant.name,
  });
  const body = renderTemplate(template?.body || INVITATION_BODY, {
    first_name: firstNameFrom(applicant.name),
    position_title: position.title,
    owner_name: senderName,
    applicant_name: applicant.name,
  });
  const invite =
    action && applicant.email
      ? {
          ...gmailComposeLink({ ownerEmail: senderEmail, to: applicant.email, subject, body }),
          copyText: emailCopyText(subject, body),
          hint: action.hint,
        }
      : null;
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
            {nextStep ? <span className="text-muted">Next step → {nextStep.label}</span> : null}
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
        <ApplicantActions
          aiConfigured={aiStatus.available}
          applicationId={application.id}
          invite={invite}
          rubricId={rubric?.id ?? null}
          scored={Boolean(snapshot)}
        />
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Change stage manually</summary>
          <form action={changeStageAction.bind(null, application.id)} className="mt-2 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="stage-select">Stage</label>
            <select id="stage-select" className="h-9 rounded-md border border-border bg-white px-3 text-sm" name="stageId" defaultValue={application.stageId}>
              {stageList.map((item) => (
                <option key={item.id} value={item.id}>{STAGE_LABELS[item.key] ?? item.label}</option>
              ))}
            </select>
            <Button type="submit" variant="outline">Update stage</Button>
          </form>
        </details>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="space-y-3">
          <ApplicantHighlights links={links} rules={rubric?.rules ?? null} scoring={<ScoreCard aiConfigured={aiStatus.available} applicationId={application.id} rubric={rubric} snapshot={snapshot} />} snapshot={snapshot} usBased={applicant.usBased} />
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
          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">Next step</h2>
            <p className="text-sm text-muted">Showing: {displayNextStep(stage.key, applicant.nextStep)}</p>
            <form action={updateNextStepAction.bind(null, application.id)} className="space-y-2">
              <input
                name="nextStep"
                aria-label="Next step override"
                placeholder="Leave blank to use the stage default"
                defaultValue={applicant.nextStep ?? ""}
                className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm"
              />
              <input
                name="nextStepDue"
                aria-label="Next step due date"
                type="date"
                defaultValue={applicant.nextStepDue ?? ""}
                className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm"
              />
              <Button type="submit" variant="outline">
                Save next step
              </Button>
            </form>
            <h2 className="pt-2 font-semibold">Owner</h2>
            <form action={assignOwnerAction.bind(null, application.id)} className="space-y-2">
              <select className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm" name="ownerId" defaultValue={application.ownerAdminId ?? ""}>
                <option value="">Unassigned</option>
                {adminList.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="outline">
                Assign owner
              </Button>
            </form>
          </Card>
          <Card className="p-4">
            <h2 className="font-semibold">Note</h2>
            <form action={addNoteAction.bind(null, application.id)} className="mt-2 space-y-2">
              <Textarea name="body" placeholder="What happened?" required />
              <Button type="submit" variant="outline">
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
