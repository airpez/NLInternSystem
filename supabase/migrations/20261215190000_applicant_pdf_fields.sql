-- Columns from David's Dec 10 applicant table, plus urls and the original email body.
-- Safe to paste into the Supabase SQL editor. New columns are nullable.
-- Existing RLS policies on applicants already cover them. name, school, and phone
-- already exist and are not recreated. score is stored as hand_score so it is
-- not the computed auto/reviewer/total score. The app does not decide from it.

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
alter table public.applicants
  add constraint applicants_resume_attached_check
  check (resume_attached is null or resume_attached in ('yes', 'no', 'opened'));
