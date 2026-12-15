import { PROFILE_FIELDS } from "@/lib/map-answers";

const FIELD_MAP_EXAMPLE = `{
  "q_name": "name",
  "q_email": "email",
  "q_school": "school",
  "q_city_state": "city_state",
  "q_us_based": "us_based",
  "q_resume": "resume",
  "position_slug": "position_slug"
}`;

const SCORING_DEFAULT = `{}`;

const SCORING_EXPLICIT = `{
  "hard_filters": [
    { "type": "us_based", "equals": true }
  ]
}`;

const SCORING_OFF = `{
  "hard_filters": []
}`;

export function FormbricksHelp() {
  return (
    <details className="rounded-md border border-border bg-[#f7f3ea] px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">Help</summary>
      <div className="mt-3 space-y-4 text-sm text-[#3d3832]">
        <section>
          <h3 className="font-medium">Form id</h3>
          <p className="mt-1">
            The Formbricks survey id for this position, from the form URL or its settings. Intake checks a hidden <span className="font-mono text-xs">position_slug</span> first. If that slug is missing or unknown, it matches the webhook <span className="font-mono text-xs">surveyId</span> to this form id.
          </p>
        </section>
        <section>
          <h3 className="font-medium">Public URL</h3>
          <p className="mt-1">
            The link applicants open. Paste the Formbricks share link here so the team can copy it from the positions list into a job post or email. Intake does not read this URL.
          </p>
        </section>
        <section>
          <h3 className="font-medium">Field map</h3>
          <p className="mt-1">
            JSON object of strings. The key is the Formbricks question id or question code. The value is the applicant field. A key is read from the response answers, then from question codes. <span className="font-mono text-xs">position_slug</span> is also read when it is not in the map.
          </p>
          <pre className="mt-2 overflow-x-auto rounded bg-white p-2 font-mono text-xs">{FIELD_MAP_EXAMPLE}</pre>
          <p className="mt-2">
            Fields that fill the applicant record: {PROFILE_FIELDS.join(", ")}. <span className="font-mono text-xs">city_state</span> splits on the first comma. <span className="font-mono text-xs">us_based</span> accepts yes or no. Any other value is stored on the application answers and is not a profile column.
          </p>
        </section>
        <section>
          <h3 className="font-medium">Scoring config</h3>
          <p className="mt-1">
            This does not award points. It only decides the &quot;Doesn&apos;t meet requirements&quot; flag. <span className="font-mono text-xs">{"{}"}</span> keeps the default: the applicant must be based in the US. Unknown and non-US applicants are flagged and stay in the list. An empty <span className="font-mono text-xs">hard_filters</span> list turns that flag off. <span className="font-mono text-xs">field_rules</span>, <span className="font-mono text-xs">keyword_rules</span>, and the score weights are saved and not applied yet. Auto score, reviewer score, and total stay blank.
          </p>
          <pre className="mt-2 overflow-x-auto rounded bg-white p-2 font-mono text-xs">{SCORING_DEFAULT}</pre>
          <pre className="mt-2 overflow-x-auto rounded bg-white p-2 font-mono text-xs">{SCORING_EXPLICIT}</pre>
          <pre className="mt-2 overflow-x-auto rounded bg-white p-2 font-mono text-xs">{SCORING_OFF}</pre>
        </section>
        <section>
          <h3 className="font-medium">Recalculate the US-based flag</h3>
          <p className="mt-1">
            Check this before saving to re-run the flag for every applicant on this position, using the US-based value already stored on each person and the scoring config you are saving. It does not re-read form answers or the field map. Use it after you change the scoring config.
          </p>
        </section>
        <section>
          <h3 className="font-medium">Filters and table</h3>
          <p className="mt-1">
            Search matches name, email, or school. Filters are stage, owner, US-based (Yes, No, or Unknown), and requirements. Applicants who don&apos;t meet requirements sort to the bottom and stay visible.
          </p>
        </section>
      </div>
    </details>
  );
}
