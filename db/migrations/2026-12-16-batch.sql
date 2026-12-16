-- Combined, idempotent, additive SQL for today's batch.
-- Safe to run on the current live schema before the code is deployed.
-- Covers PR 1 (stage label + invitation), PR 3 (position owner and threshold),
-- PR 4 (owner alert template), and PR 5 (saved AI connections).
-- Does not drop anything.

update public.stages
set label = 'Communication sent'
where key = 'task_sent'
  and label is distinct from 'Communication sent';

insert into public.email_templates (key, subject, body, audience, active)
values (
  'invitation_to_meet',
  'A short call about {{position_title}}',
  $invite$Hi {{first_name}},

I would like to set up a short call to talk about the {{position_title}} role. Reply with a couple of times that work for you.

{{owner_name}}$invite$,
  'applicant',
  true
)
on conflict (key) do nothing;

alter table public.positions
  add column if not exists owner_admin_id uuid references public.admins(id) on delete set null,
  add column if not exists notify_threshold integer;

insert into public.email_templates (key, subject, body, audience, active)
values (
  'owner_new_applicant_alert',
  '{{applicant_name}} scored {{score}} for {{position_title}}',
  $alert${{applicant_name}} applied for {{position_title}}.
Score: {{score}}
{{badge}}
{{reason}}

{{application_url}}$alert$,
  'internal',
  true
)
on conflict (key) do nothing;

create table if not exists public.ai_connections (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text not null,
  endpoint_url text not null default '',
  label text not null default '',
  key_ciphertext text not null,
  key_last4 text not null,
  active boolean not null default false,
  created_by uuid references public.admins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_connection_events (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.admins(id) on delete set null,
  action text not null,
  connection_id uuid,
  provider text not null default '',
  model text not null default '',
  label text not null default '',
  created_at timestamptz not null default now()
);
