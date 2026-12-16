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
