-- Per-position scoring rubrics. Safe to paste into the Supabase SQL editor more than once.
-- Tiers, cutoffs, and flags are labels only. They do not change stage and they do not hide anyone.
-- The Digital Dev Ops draft is inserted only when that position already exists, and only once.

create table if not exists public.rubrics (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references public.positions (id) on delete cascade,
  version integer not null,
  title text not null,
  status text not null default 'draft',
  rules jsonb not null default '{}'::jsonb,
  copied_from_id uuid references public.rubrics (id) on delete set null,
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (position_id, version)
);

alter table public.rubrics drop constraint if exists rubrics_status_check;
alter table public.rubrics
  add constraint rubrics_status_check
  check (status in ('draft', 'approved', 'archived'));

create unique index if not exists rubrics_one_approved_per_position
  on public.rubrics (position_id)
  where status = 'approved';

create index if not exists rubrics_position_id_idx on public.rubrics (position_id);

create table if not exists public.rubric_factors (
  id uuid primary key default gen_random_uuid(),
  rubric_id uuid not null references public.rubrics (id) on delete cascade,
  sort_order integer not null,
  key text not null,
  name text not null,
  max_points integer not null,
  why_it_matters text not null default '',
  style text not null,
  definition jsonb not null default '{}'::jsonb,
  unique (rubric_id, key)
);

alter table public.rubric_factors drop constraint if exists rubric_factors_style_check;
alter table public.rubric_factors
  add constraint rubric_factors_style_check
  check (style in ('pick_one', 'count', 'sum_parts', 'bonus', 'deduction'));

create index if not exists rubric_factors_rubric_id_idx on public.rubric_factors (rubric_id, sort_order);

alter table public.applications add column if not exists rubric_id uuid references public.rubrics (id) on delete set null;
alter table public.applications add column if not exists score_tier text;

revoke all on table public.rubrics from anon;
revoke all on table public.rubric_factors from anon;
grant select, insert, update, delete on table public.rubrics to authenticated, service_role;
grant select, insert, update, delete on table public.rubric_factors to authenticated, service_role;
alter table public.rubrics enable row level security;
alter table public.rubric_factors enable row level security;

drop policy if exists rubrics_allowlisted_admin_all on public.rubrics;
create policy rubrics_allowlisted_admin_all
  on public.rubrics
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

drop policy if exists rubric_factors_allowlisted_admin_all on public.rubric_factors;
create policy rubric_factors_allowlisted_admin_all
  on public.rubric_factors
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

with target as (
  select p.id as position_id
  from public.positions p
  where p.title ilike '%digital dev ops%'
     or p.slug ilike '%digital-dev-ops%'
  order by case when p.title ilike 'Digital Dev Ops - Jr. Engineer Intern' then 0 else 1 end, p.created_at
  limit 1
),
inserted as (
  insert into public.rubrics (position_id, version, title, status, rules)
  select
    t.position_id,
    coalesce((select max(r.version) from public.rubrics r where r.position_id = t.position_id), 0) + 1,
    'Proposed Dec 15',
    'draft',
    $jr${"cutoffs":[{"id":"X1","label":"High school student","when":{"type":"factor_level","factorKey":"level_stage","levelId":"high_school"},"effect":{"type":"not_eligible"}},{"id":"X2","label":"Applied for FDE or full-time only","when":{"type":"factor_level","factorKey":"applied_for","levelId":"full_time_only"},"effect":{"type":"move_to_bank","bank":"FDE bank"}},{"id":"X3","label":"Business-only, no technical work named","when":{"type":"factor_level","factorKey":"hands_on","levelId":"none"},"effect":{"type":"not_eligible"}},{"id":"X4","label":"Cannot start until summer 2027 or later","when":{"type":"factor_level","factorKey":"availability","levelId":"summer_2027"},"effect":{"type":"cap_total","cap":79}}],"flags":[{"id":"outside_us","label":"Outside the US","when":{"type":"applicant_boolean","field":"us_based","equals":false}},{"id":"visa","label":"Visa or CPT","when":{"type":"text_contains","terms":["visa","cpt","opt","sponsorship"]}},{"id":"auth_unknown","label":"Work authorization unknown","when":{"type":"applicant_boolean","field":"us_based","equals":null}},{"id":"no_resume","label":"No resume file","when":{"type":"no_resume_file"}}],"tiers":[{"label":"Interview","min":80},{"label":"Maybe","min":65},{"label":"Pass","min":0}],"notEligibleTier":"Not eligible","notEligibleCutoffs":["X1","X3"],"tieBreak":[{"type":"factor","factorKey":"availability"},{"type":"factor","factorKey":"hands_on"},{"type":"earlier_application"}],"switches":[{"id":"score_abroad_same_as_us","label":"Score applicants abroad the same as US","enabled":false,"factorKey":"work_auth"}]}$jr$::jsonb
  from target t
  where not exists (
    select 1 from public.rubrics r
    where r.position_id = t.position_id and r.title = 'Proposed Dec 15'
  )
  returning id
),
factor_rows (sort_order, key, name, max_points, why_it_matters, style, definition) as (
  values
  (0, 'hands_on', 'Hands-on relevant work', 30, 'Shipped infrastructure plus an AI or automation build is the work this internship needs.', 'pick_one', $jf0${"levels": [{"id": "both", "label": "Infrastructure and AI", "points": 30, "earns": "Built or shipped work showing both infrastructure (Docker, CI/CD, cloud hosting, Linux servers, monitoring) and an AI or automation build (LLM or agent app, workflow automation, data pipeline)."}, {"id": "one", "label": "One of the two", "points": 22, "earns": "Shows one of those two, not both."}, {"id": "projects", "label": "Real projects", "points": 14, "earns": "Real projects (apps, models, data analysis, tools) but neither infrastructure nor an AI build."}, {"id": "coursework", "label": "Coursework or a claim", "points": 6, "earns": "Coursework, one unnamed project, or a general claim."}, {"id": "none", "label": "Nothing technical", "points": 0, "earns": "Skills list only, or nothing technical."}]}$jf0$::jsonb),
  (1, 'tech_stack', 'Tech stack match', 15, 'The stack should overlap the tools the team already uses.', 'count', $jf1${"areas": [{"id": "devops", "label": "DevOps and cloud", "detail": "Docker, CI/CD, AWS, Azure, GCP, Linux, Kubernetes"}, {"id": "backend", "label": "Python or backend APIs", "detail": "Python or backend APIs"}, {"id": "ai", "label": "AI, ML, or LLM tools", "detail": "AI, ML, or LLM tools"}, {"id": "automation", "label": "Automation or data pipelines", "detail": "Workflow automation, data pipelines, or internal tools"}], "countPoints": [{"count": 4, "points": 15}, {"count": 3, "points": 11}, {"count": 2, "points": 7}, {"count": 1, "points": 3}, {"count": 0, "points": 0}]}$jf1$::jsonb),
  (2, 'availability', 'Availability for a Feb 1 start', 15, 'The internship starts February 1.', 'pick_one', $jf2${"levels": [{"id": "feb", "label": "Feb 1 or now", "points": 15, "earns": "Can start Feb 1 or earlier for the full term, or is available now."}, {"id": "part_time", "label": "Part time or flexible", "points": 10, "earns": "Part time only (about 20 hours a week) or flexible."}, {"id": "not_stated", "label": "Not stated", "points": 7, "earns": "Start date is not stated."}, {"id": "april", "label": "April or later", "points": 4, "earns": "April or later in the spring."}, {"id": "summer_2027", "label": "Summer 2027 or later", "points": 0, "earns": "Summer 2027 or later only."}]}$jf2$::jsonb),
  (3, 'level_stage', 'Level or stage', 10, 'The seat is for a current student or a recent graduate.', 'pick_one', $jf3${"levels": [{"id": "early_grad", "label": "Master's or grad 2028", "points": 10, "earns": "Master's student, expected graduation 2028 or earlier, or finished within the last year."}, {"id": "later_grad", "label": "Grad 2029 or community college", "points": 8, "earns": "Expected graduation 2029 or later, or community college."}, {"id": "not_stated", "label": "Year not stated", "points": 5, "earns": "Student or graduate, year not stated."}, {"id": "graduated_earlier", "label": "Graduated over a year ago", "points": 3, "earns": "Graduated more than a year ago."}, {"id": "high_school", "label": "High school", "points": 0, "earns": "High school student."}]}$jf3$::jsonb),
  (4, 'work_auth', 'Work authorization', 10, 'The person needs to be able to work in the US. Someone outside the US stays on the list and is flagged.', 'pick_one', $jf4${"levels": [{"id": "authorized", "label": "US-based or authorized", "points": 10, "earns": "US-based or authorized to work in the US.", "map": {"source": "applicant", "key": "us_based", "op": "boolean", "value": "true"}}, {"id": "unknown", "label": "Unknown", "points": 5, "earns": "Work authorization is unknown.", "map": {"source": "applicant", "key": "us_based", "op": "boolean", "value": "null"}}, {"id": "needs_visa", "label": "Needs visa or outside the US", "points": 0, "earns": "Needs visa, sponsorship, CPT, or OPT, or is outside the US.", "map": {"source": "applicant", "key": "us_based", "op": "boolean", "value": "false"}}]}$jf4$::jsonb),
  (5, 'applied_for', 'Applied for the internship', 5, 'This list is for the internship, not a full-time seat.', 'pick_one', $jf5${"levels": [{"id": "internship", "label": "Applied for the internship", "points": 5, "earns": "Applied for the internship."}, {"id": "general", "label": "General inquiry", "points": 3, "earns": "General inquiry, open to an internship, part-time, or entry-level role."}, {"id": "full_time_only", "label": "Full-time only", "points": 0, "earns": "Applied for FDE or a full-time role only."}]}$jf5$::jsonb),
  (6, 'materials', 'Application quality and materials', 10, 'A resume file and a specific note show what the person would actually work on.', 'sum_parts', $jf6${"parts": [{"id": "resume", "name": "Resume", "levels": [{"id": "file", "label": "File attached", "points": 4, "earns": "Resume file attached.", "map": {"source": "resume_file", "op": "present"}}, {"id": "link", "label": "Drive link only", "points": 2, "earns": "Drive link only.", "map": {"source": "applicant", "key": "resume_attached", "op": "present"}}, {"id": "none", "label": "None", "points": 0, "earns": "No resume.", "fallback": true}]}, {"id": "note", "name": "Note", "levels": [{"id": "specific", "label": "Names projects and tools", "points": 6, "earns": "Names specific projects or tools and what they would work on."}, {"id": "some", "label": "Some specifics", "points": 3, "earns": "Some specifics, but broad."}, {"id": "generic", "label": "Generic", "points": 0, "earns": "Generic note."}]}]}$jf6$::jsonb),
  (7, 'liberty', 'Liberty bonus', 5, 'Liberty University is a bonus, not a requirement.', 'bonus', $jf7${"levels": [{"id": "yes", "label": "Liberty University", "points": 5, "earns": "Attends or graduated from Liberty University.", "map": {"source": "applicant", "key": "school", "op": "contains", "value": "liberty"}}, {"id": "no", "label": "Not Liberty", "points": 0, "earns": "Does not name Liberty University.", "fallback": true}]}$jf7$::jsonb),
  (8, 'overqualified', 'Overqualified deduction', 0, 'A senior engineer is a poor fit for an intern seat. Internships, part-time, and school work do not count.', 'deduction', $jf8${"levels": [{"id": "senior", "label": "Five or more years, or a senior title", "points": -20, "earns": "Five or more years of full-time engineering, or a senior, lead, staff, or architect title."}, {"id": "mid", "label": "Three or more years", "points": -10, "earns": "Three or more years, or a finished master's plus one or more years of full-time industry engineering."}, {"id": "none", "label": "No deduction", "points": 0, "earns": "Otherwise. Internships, part-time, and school work do not count."}]}$jf8$::jsonb)
)
insert into public.rubric_factors (rubric_id, sort_order, key, name, max_points, why_it_matters, style, definition)
select inserted.id, f.sort_order, f.key, f.name, f.max_points, f.why_it_matters, f.style, f.definition
from inserted
cross join factor_rows f;
