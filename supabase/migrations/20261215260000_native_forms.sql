-- Native intake forms. Safe to paste into the Supabase SQL editor more than once.
-- Admins manage forms. The public apply page reads published forms through the server, not the Data API.
-- Formbricks intake is unchanged.

create table if not exists public.forms (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references public.positions (id) on delete cascade,
  title text not null,
  intro text,
  status text not null default 'draft',
  public_slug text not null unique,
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.forms drop constraint if exists forms_status_check;
alter table public.forms
  add constraint forms_status_check
  check (status in ('draft', 'published', 'closed'));

create unique index if not exists forms_one_published_per_position
  on public.forms (position_id)
  where status = 'published';

create table if not exists public.form_fields (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms (id) on delete cascade,
  sort_order integer not null,
  key text not null,
  label text not null,
  help_text text,
  field_type text not null,
  required boolean not null default false,
  options jsonb,
  maps_to text,
  unique (form_id, key)
);

alter table public.form_fields drop constraint if exists form_fields_type_check;
alter table public.form_fields
  add constraint form_fields_type_check
  check (field_type in (
    'text', 'long_text', 'email', 'phone', 'url', 'select', 'multi_select', 'checkbox', 'date', 'number', 'file'
  ));

create index if not exists form_fields_form_id_idx on public.form_fields (form_id, sort_order);

revoke all on table public.forms from anon;
revoke all on table public.form_fields from anon;
grant select, insert, update, delete on table public.forms to authenticated, service_role;
grant select, insert, update, delete on table public.form_fields to authenticated, service_role;
alter table public.forms enable row level security;
alter table public.form_fields enable row level security;

drop policy if exists forms_allowlisted_admin_all on public.forms;
create policy forms_allowlisted_admin_all
  on public.forms
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

drop policy if exists form_fields_allowlisted_admin_all on public.form_fields;
create policy form_fields_allowlisted_admin_all
  on public.form_fields
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

alter table public.applicant_documents drop constraint if exists applicant_documents_source_check;
alter table public.applicant_documents
  add constraint applicant_documents_source_check
  check (source in ('formbricks', 'admin_upload', 'email_import', 'form'));
