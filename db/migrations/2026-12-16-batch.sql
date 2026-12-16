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

-- The Next.js server reads these tables through DATABASE_URL (the table owner),
-- not the anon or authenticated API. key_ciphertext stays off PostgREST.

drop trigger if exists ai_connections_set_updated_at on public.ai_connections;
create trigger ai_connections_set_updated_at
  before update on public.ai_connections
  for each row execute function public.set_updated_at();

revoke all on table public.ai_connections from anon;
revoke all on table public.ai_connections from authenticated;
grant select, insert, update, delete on table public.ai_connections to service_role;
alter table public.ai_connections enable row level security;

drop policy if exists ai_connections_allowlisted_admin_all on public.ai_connections;
create policy ai_connections_allowlisted_admin_all
  on public.ai_connections
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

revoke all on table public.ai_connection_events from anon;
grant select, insert, update, delete on table public.ai_connection_events to authenticated, service_role;
alter table public.ai_connection_events enable row level security;

drop policy if exists ai_connection_events_allowlisted_admin_all on public.ai_connection_events;
create policy ai_connection_events_allowlisted_admin_all
  on public.ai_connection_events
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());
