-- Debug rows for CSV import. Safe to paste into the Supabase SQL editor more than once.
-- The app still imports if this table is missing: it logs a warning and continues.
-- Only allowlisted admins can read or write through the Data API.

create table if not exists public.import_runs (
  id text primary key,
  admin_id uuid references public.admins (id) on delete set null,
  admin_email text,
  file_name text,
  row_count integer not null,
  counts jsonb not null,
  errors jsonb not null,
  started_at timestamptz not null,
  finished_at timestamptz not null
);

create index if not exists import_runs_started_at_idx
  on public.import_runs (started_at desc);

revoke all on table public.import_runs from anon;
grant select, insert, update, delete on table public.import_runs to authenticated, service_role;
alter table public.import_runs enable row level security;

drop policy if exists import_runs_allowlisted_admin_all on public.import_runs;
create policy import_runs_allowlisted_admin_all
  on public.import_runs
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());
