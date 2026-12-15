-- Row Level Security and the private resumes bucket.
-- The Next.js server connects with DATABASE_URL (the postgres role, which
-- bypasses RLS) and only after an allowlist check. These policies are what
-- stop the public Data API: the anon key cannot read or write, and an
-- authenticated JWT can read or write only when the email is an active admin.
-- There is no anon insert policy. Formbricks intake is POST /api/intake/formbricks,
-- which checks the webhook signature and then writes. It is not a Data API grant.
--
-- The resumes bucket is also declared in config.toml so the GitHub integration
-- deploys it. The insert below is on conflict do nothing because config may
-- create the bucket before this migration runs.

create or replace function public.is_allowlisted_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admins
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
      and active = true
  );
$$;

comment on function public.is_allowlisted_admin is
  'True when the request JWT email matches an active public.admins row.';

revoke all on function public.is_allowlisted_admin() from public;
revoke all on function public.is_allowlisted_admin() from anon;
grant execute on function public.is_allowlisted_admin() to authenticated;

do $$
declare
  table_name text;
  names text[] := array[
    'admins',
    'stages',
    'positions',
    'applicants',
    'applications',
    'scorecards',
    'activities',
    'email_templates',
    'email_logs'
  ];
begin
  foreach table_name in array names
  loop
    execute format('revoke all on table public.%I from anon', table_name);
    execute format(
      'grant select, insert, update, delete on table public.%I to authenticated, service_role',
      table_name
    );
    execute format('alter table public.%I enable row level security', table_name);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_allowlisted_admin()) with check (public.is_allowlisted_admin())',
      table_name || '_allowlisted_admin_all',
      table_name
    );
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes',
  'resumes',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword'
  ]
)
on conflict (id) do nothing;

create policy resumes_allowlisted_admin_select
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'resumes' and public.is_allowlisted_admin());

create policy resumes_allowlisted_admin_insert
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'resumes' and public.is_allowlisted_admin());

create policy resumes_allowlisted_admin_update
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'resumes' and public.is_allowlisted_admin())
  with check (bucket_id = 'resumes' and public.is_allowlisted_admin());

create policy resumes_allowlisted_admin_delete
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'resumes' and public.is_allowlisted_admin());
