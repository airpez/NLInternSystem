-- Safe to paste into the Supabase SQL editor whether or not the Dec 10
-- applicant columns from 20261215190000 are already present.
-- Adds those columns if they are missing, drops the resume_attached check
-- (the real file stores free text), and allows applicants with no email.
-- Existing RLS policies on applicants already cover the columns.

alter table public.applicants add column if not exists hand_score integer;
alter table public.applicants add column if not exists year_or_grad text;
alter table public.applicants add column if not exists major text;
alter table public.applicants add column if not exists based_in text;
alter table public.applicants add column if not exists key_skills text;
alter table public.applicants add column if not exists notable_work text;
alter table public.applicants add column if not exists resume_attached text;
alter table public.applicants add column if not exists why_this_score text;
alter table public.applicants add column if not exists applied_date date;
alter table public.applicants add column if not exists emails text[];
alter table public.applicants add column if not exists url_1 text;
alter table public.applicants add column if not exists url_2 text;
alter table public.applicants add column if not exists url_3 text;
alter table public.applicants add column if not exists email_text text;

alter table public.applicants drop constraint if exists applicants_hand_score_check;
alter table public.applicants
  add constraint applicants_hand_score_check
  check (hand_score is null or hand_score between 1 and 5);

alter table public.applicants drop constraint if exists applicants_resume_attached_check;

alter table public.applicants alter column email drop not null;

create unique index if not exists applicants_no_email_name_applied_date_idx
  on public.applicants (lower(btrim(name)), applied_date)
  nulls not distinct
  where email is null;
