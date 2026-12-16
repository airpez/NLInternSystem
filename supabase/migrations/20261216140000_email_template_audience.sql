-- Who an email template is written for. Safe to paste into the Supabase SQL editor more than once.
-- Does not turn any template on and does not send mail.

alter table public.email_templates add column if not exists audience text;

update public.email_templates
set audience = 'internal'
where key in ('new_applicant_alert', 'stale_reminder', 'weekly_digest')
  and audience is null;

update public.email_templates
set audience = 'applicant'
where audience is null
   or audience not in ('internal', 'applicant');

alter table public.email_templates alter column audience set default 'applicant';

alter table public.email_templates drop constraint if exists email_templates_audience_check;
alter table public.email_templates
  add constraint email_templates_audience_check
  check (audience in ('internal', 'applicant'));

alter table public.email_templates alter column audience set not null;
