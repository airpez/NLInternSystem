-- Optional next-step override on the applicant. Safe to run more than once.
-- Clearing the text in the app stores null and the In Process page uses the stage default.

alter table public.applicants add column if not exists next_step text;
alter table public.applicants add column if not exists next_step_due date;
