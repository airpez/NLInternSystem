-- Next Layer Applicant Manager
-- Applied by the Supabase GitHub integration on merge to main, and by
-- `supabase db push` / `supabase db reset`. Do not run an ORM migrator.
-- The cloud project (ydmslwqghbquqrmsigye) was empty. Every object lives in
-- public. This file does not alter extensions, auth, or storage.
-- Query mirror: src/db/schema.ts

create table public.admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint admins_email_lowercase check (email = lower(email)),
  constraint admins_email_domain check (email ~ '^[^@[:space:]]+@nextlayer\.us$')
);

create table public.stages (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  label text not null,
  sort_order integer not null unique,
  stale_after_days integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  track text not null,
  description text not null default '',
  location_note text,
  start_date date,
  length text,
  status text not null default 'draft',
  formbricks_form_id text,
  public_url text,
  field_map jsonb not null default '{}'::jsonb,
  scoring_config jsonb not null default '{}'::jsonb,
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint positions_track_check check (track in ('consulting', 'software_factory')),
  constraint positions_status_check check (status in ('draft', 'open', 'closed'))
);

create table public.applicants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  phone text,
  school text,
  grad_date text,
  city text,
  state text,
  us_based boolean,
  source text not null,
  resume_path text,
  resume_filename text,
  resume_text text,
  github_url text,
  linkedin_url text,
  portfolio_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applicants_email_lowercase check (email = lower(email)),
  constraint applicants_source_check check (source in ('form', 'csv_import', 'email'))
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants (id) on delete cascade,
  position_id uuid not null references public.positions (id) on delete cascade,
  formbricks_response_id text unique,
  answers jsonb not null default '{}'::jsonb,
  raw_response jsonb,
  stage_id uuid not null references public.stages (id),
  owner_admin_id uuid references public.admins (id) on delete set null,
  auto_score numeric,
  reviewer_score numeric,
  total_score numeric,
  score_breakdown jsonb not null default '[]'::jsonb,
  meets_requirements boolean not null default true,
  requirement_reasons jsonb not null default '[]'::jsonb,
  stage_entered_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_applicant_position_unique unique (applicant_id, position_id)
);

create table public.scorecards (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  admin_id uuid references public.admins (id) on delete set null,
  stage_id uuid references public.stages (id) on delete set null,
  scores jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now()
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  admin_id uuid references public.admins (id) on delete set null,
  actor text not null default 'system',
  type text not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint activities_actor_check check (actor in ('admin', 'system')),
  constraint activities_type_check check (
    type in ('note', 'stage_change', 'email_sent', 'score', 'import', 'owner_change')
  )
);

create table public.email_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  subject text not null,
  body text not null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.email_logs (
  id uuid primary key default gen_random_uuid(),
  application_id uuid references public.applications (id) on delete set null,
  admin_id uuid references public.admins (id) on delete set null,
  template_key text not null,
  to_address text not null,
  status text not null,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint email_logs_status_check check (status in ('skipped', 'sent', 'failed'))
);

create index applications_position_id_idx on public.applications (position_id);
create index applications_stage_id_idx on public.applications (stage_id);
create index applications_owner_admin_id_idx on public.applications (owner_admin_id);
create index applications_last_activity_at_idx on public.applications (last_activity_at desc);
create index applications_meets_requirements_idx on public.applications (meets_requirements);
create index activities_application_id_idx on public.activities (application_id, created_at desc);
create index applicants_name_idx on public.applicants (name);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger stages_set_updated_at
  before update on public.stages
  for each row execute function public.set_updated_at();

create trigger positions_set_updated_at
  before update on public.positions
  for each row execute function public.set_updated_at();

create trigger applicants_set_updated_at
  before update on public.applicants
  for each row execute function public.set_updated_at();

create trigger applications_set_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

create trigger email_templates_set_updated_at
  before update on public.email_templates
  for each row execute function public.set_updated_at();

-- Reference data the app needs on production. seed.sql is not applied there.
insert into public.stages (id, key, label, sort_order, stale_after_days) values
  ('10000000-0000-4000-8000-000000000001', 'new', 'New', 10, 2),
  ('10000000-0000-4000-8000-000000000002', 'screening', 'Screening', 20, 5),
  ('10000000-0000-4000-8000-000000000003', 'task_sent', 'Task sent', 30, 5),
  ('10000000-0000-4000-8000-000000000004', 'interview', 'Interview', 40, 7),
  ('10000000-0000-4000-8000-000000000005', 'offer', 'Offer', 50, 5),
  ('10000000-0000-4000-8000-000000000006', 'hired', 'Hired', 60, null),
  ('10000000-0000-4000-8000-000000000007', 'declined', 'Declined', 70, null),
  ('10000000-0000-4000-8000-000000000008', 'withdrawn', 'Withdrawn', 80, null),
  ('10000000-0000-4000-8000-000000000009', 'on_hold', 'On hold', 90, 14);

insert into public.email_templates (key, subject, body, active) values
  (
    'application_received',
    'We received your application for {{position_title}}',
    E'Hi {{first_name}},\n\nWe received your application for {{position_title}}. A person on the Next Layer team will read it. This mailbox does not send automatic decisions.\n',
    false
  ),
  (
    'stage_update',
    'Update on your {{position_title}} application',
    E'Hi {{first_name}},\n\nYour application for {{position_title}} is now in {{stage}}. If you have questions, reply to the person who wrote you.\n',
    false
  ),
  (
    'decision',
    'Your {{position_title}} application',
    E'Hi {{first_name}},\n\nThis note is sent by a person, from the applicant page, after they preview it. The app never sends it on its own.\n',
    false
  ),
  (
    'new_applicant_alert',
    'New applicant for {{position_title}}',
    E'{{first_name}} applied for {{position_title}}.\n{{app_link}}\n',
    false
  ),
  (
    'stale_reminder',
    'Applicant waiting in {{stage}}',
    E'{{first_name}} ({{position_title}}) is still in {{stage}}. Owner: {{owner_name}}.\n{{app_link}}\n',
    false
  ),
  (
    'weekly_digest',
    'Weekly internship digest',
    E'Counts by stage, new this week, stale items, and the top scores. Not sent until a provider is configured and this template is turned on.\n',
    false
  );
