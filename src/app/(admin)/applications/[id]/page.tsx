import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ApplicantDocuments } from "@/components/applicant-documents";
import { ScoreCard } from "@/components/score-card";
import { StageTimeline } from "@/components/stage-timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { addNoteAction, assignOwnerAction, changeStageAction, updateNextStepAction } from "@/server/actions";
import { displayNextStep } from "@/lib/in-process";
import { readSnapshot } from "@/lib/rubric-score";
import { getApplicationDetail, listActiveAdmins, listStages } from "@/server/queries";
import { scoringAiStatus } from "@/server/scoring-ai";
import { editableRubric, listPositionRubrics } from "@/server/rubric-store";
import { displayAnswer, fieldLabel, formatWhen, locationLabel, requirementText, requirementVariant, scoreLabel, usBasedPresentation } from "@/lib/utils";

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
  const links = [
    ["GitHub", applicant.githubUrl],
    ["LinkedIn", applicant.linkedinUrl],
    ["Portfolio", applicant.portfolioUrl],
    ["URL 1", applicant.url1],
    ["URL 2", applicant.url2],
    ["URL 3", applicant.url3],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">
            <Link href={`/positions/${position.slug}`}>{position.title}</Link>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{applicant.name}</h1>
          <p className="text-sm text-muted">{applicant.email ?? "No email on file"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="accent">{stage.label}</Badge>
          <RequirementBadge meets={application.meetsRequirements} reasons={application.requirementReasons ?? []} />
        </div>
      </header>

      <Card className="p-4">
        <div className="overflow-x-auto">
          <h2 className="sr-only">Stage</h2>
          <StageTimeline stageKey={stage.key} history={timeline} />
        </div>
        <form action={changeStageAction.bind(null, application.id)} className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <label className="sr-only" htmlFor="stage-select">
              Stage
            </label>
            <select
              id="stage-select"
              className="h-9 rounded-md border border-border bg-white px-3 text-sm"
              name="stageId"
              defaultValue={application.stageId}
            >
              {stageList.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <Button type="submit">Update stage</Button>
          </form>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="space-y-4">
          <ScoreCard aiConfigured={aiStatus.available} applicationId={application.id} rubric={rubric} snapshot={snapshot} />
          <Card className="grid gap-4 p-4 sm:grid-cols-2">
            <Fact label="Phone" value={applicant.phone} />
            <Fact label="School" value={applicant.school} />
            <Fact label="Graduation" value={applicant.gradDate} />
            <Fact label="Location" value={locationLabel(applicant.city, applicant.state, applicant.basedIn)} />
            <div>
              <p className="text-xs tracking-wide text-muted uppercase">US-based</p>
              <UsBasedFact value={applicant.usBased} />
            </div>
            <Fact label="Source" value={applicant.source.replaceAll("_", " ")} />
            <Fact label="Owner" value={ownerName} />
            <Fact label="Days in stage" value={String(detail.daysInStage)} />
            <Fact label="Auto score" value={scoreLabel(application.autoScore)} />
            <Fact label="Reviewer score" value={scoreLabel(application.reviewerScore)} />
            <Fact label="Total" value={scoreLabel(application.totalScore)} />
            <Fact label="Last activity" value={formatWhen(application.lastActivityAt)} />
            <Fact label="Hand score" value={applicant.handScore == null ? null : String(applicant.handScore)} />
            <Fact label="Why this score" value={applicant.whyThisScore} />
            <Fact label="Year or grad" value={applicant.yearOrGrad} />
            <Fact label="Major" value={applicant.major} />
            <Fact label="Based in" value={applicant.basedIn} />
            <Fact label="Applied" value={applicant.appliedDate} />
            <Fact label="Resume attached" value={applicant.resumeAttached} />
            <Fact label="Key skills" value={applicant.keySkills} />
            <Fact label="Notable work" value={applicant.notableWork} />
            <Fact label="Emails" value={applicant.emails?.join(", ") ?? null} />
          </Card>
          {applicant.emailText ? (
            <Card className="p-4">
              <details>
                <summary className="cursor-pointer font-semibold">Original email</summary>
                <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap font-sans text-sm">{applicant.emailText}</pre>
              </details>
            </Card>
          ) : null}

          {(application.requirementReasons ?? []).length ? (
            <Card className="p-4">
              <h2 className="font-semibold">Requirements</h2>
              <ul className="mt-2 list-disc pl-5 text-sm">
                {application.requirementReasons?.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-muted">This is a flag only. Nothing is rejected or removed automatically.</p>
            </Card>
          ) : null}

          <Card className="p-4">
            <h2 className="font-semibold">Links and resume</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {links.length ? (
                links.map(([label, href]) => (
                  <li key={label}>
                    <a className="underline" href={href}>
                      {label}
                    </a>
                  </li>
                ))
              ) : (
                <li className="text-muted">No links.</li>
              )}
            </ul>
            {applicant.resumePath ? (
              <a className="mt-3 inline-block text-sm font-medium underline" href={`/api/applications/${application.id}/resume`}>
                Download {applicant.resumeFilename ?? "resume"}
              </a>
            ) : (
              <p className="mt-3 text-sm text-muted">No resume on file.</p>
            )}
            {applicant.resumeText ? (
              <pre className="mt-3 max-h-48 overflow-auto rounded-md bg-[#f7f3ea] p-3 text-xs whitespace-pre-wrap">
                {applicant.resumeText.slice(0, 4000)}
              </pre>
            ) : null}
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold">Documents</h2>
            <div className="mt-3">
              <ApplicantDocuments
                applicationId={application.id}
                deleteError={query.documentError === "delete"}
                documents={detail.documents.map((document) => ({
                  ...document,
                  createdAt: document.createdAt.toISOString(),
                }))}
              />
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold">Form answers</h2>
            {Object.keys(application.answers ?? {}).length === 0 ? (
              <p className="mt-2 text-sm text-muted">No form answers stored.</p>
            ) : (
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                {Object.entries(application.answers).map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-xs tracking-wide text-muted uppercase">{fieldLabel(key)}</dt>
                    <dd className="text-sm">{displayAnswer(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {application.rawResponse ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm">Raw Formbricks response</summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-[#f7f3ea] p-3 text-xs">
                  {JSON.stringify(application.rawResponse, null, 2)}
                </pre>
              </details>
            ) : null}
          </Card>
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
              {timeline.map((item) => (
                <li key={item.id} className="border-l-2 border-[#d7e6e4] pl-3">
                  <p className="text-xs text-muted">
                    {formatWhen(item.createdAt)} · {item.type.replaceAll("_", " ")} · {item.adminName ?? item.actor}
                  </p>
                  <p className="text-sm">{item.body}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}

function UsBasedFact({ value }: { value: boolean | null }) {
  const badge = usBasedPresentation(value);
  return (
    <Badge className="mt-1" variant={badge.variant} aria-label={`US-based: ${badge.label}`}>
      {badge.label}
    </Badge>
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

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-xs tracking-wide text-muted uppercase">{label}</p>
      <p className="text-sm">{value && value.trim() ? value : "—"}</p>
    </div>
  );
}
