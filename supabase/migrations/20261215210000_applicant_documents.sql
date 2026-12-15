-- Applicant documents (resumes and other files).
-- Safe to paste into the Supabase SQL editor more than once.
-- Does not make the bucket public. The Next.js server uses the service role
-- only after an allowlist check and serves files with short-lived signed URLs.
-- Existing RLS on other tables is left alone.

create table if not exists public.applicant_documents (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants (id) on delete cascade,
  file_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  doc_type text not null,
  source text not null,
  uploaded_by uuid references public.admins (id) on delete set null,
  extracted_text text,
  created_at timestamptz not null default now()
);

alter table public.applicant_documents drop constraint if exists applicant_documents_doc_type_check;
alter table public.applicant_documents
  add constraint applicant_documents_doc_type_check
  check (doc_type in ('resume', 'transcript', 'cover_letter', 'other'));

alter table public.applicant_documents drop constraint if exists applicant_documents_source_check;
alter table public.applicant_documents
  add constraint applicant_documents_source_check
  check (source in ('formbricks', 'admin_upload', 'email_import'));

alter table public.applicant_documents drop constraint if exists applicant_documents_size_check;
alter table public.applicant_documents
  add constraint applicant_documents_size_check
  check (size_bytes > 0);

create index if not exists applicant_documents_applicant_id_idx
  on public.applicant_documents (applicant_id);

revoke all on table public.applicant_documents from anon;
grant select, insert, update, delete on table public.applicant_documents to authenticated, service_role;
alter table public.applicant_documents enable row level security;

drop policy if exists applicant_documents_allowlisted_admin_all on public.applicant_documents;
create policy applicant_documents_allowlisted_admin_all
  on public.applicant_documents
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities
  add constraint activities_type_check
  check (type in (
    'note',
    'stage_change',
    'email_sent',
    'email_skipped',
    'score',
    'import',
    'owner_change',
    'document'
  ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'applicant-documents',
  'applicant-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do nothing;

drop policy if exists applicant_documents_bucket_select on storage.objects;
create policy applicant_documents_bucket_select
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'applicant-documents' and public.is_allowlisted_admin());

drop policy if exists applicant_documents_bucket_insert on storage.objects;
create policy applicant_documents_bucket_insert
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'applicant-documents' and public.is_allowlisted_admin());

drop policy if exists applicant_documents_bucket_update on storage.objects;
create policy applicant_documents_bucket_update
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'applicant-documents' and public.is_allowlisted_admin())
  with check (bucket_id = 'applicant-documents' and public.is_allowlisted_admin());

drop policy if exists applicant_documents_bucket_delete on storage.objects;
create policy applicant_documents_bucket_delete
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'applicant-documents' and public.is_allowlisted_admin());
