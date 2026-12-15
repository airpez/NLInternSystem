-- Email trigger rules. Safe to paste into the Supabase SQL editor once.
-- Does not depend on the tracks migration. Does not add columns to stages.
-- Re-running updates the two starter templates and skips rules that already exist.

alter table public.email_logs drop constraint if exists email_logs_status_check;
alter table public.email_logs
  add constraint email_logs_status_check
  check (status in ('skipped', 'skipped_no_provider', 'sent', 'failed'));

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
    'owner_change'
  ));

create table if not exists public.email_rules (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.email_templates (id) on delete cascade,
  event text not null,
  stage_id uuid references public.stages (id) on delete set null,
  track_slug text,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint email_rules_event_check check (event in ('form_submitted', 'stage_entered', 'manual')),
  constraint email_rules_stage_only_on_enter check (
    (event = 'stage_entered' and stage_id is not null)
    or (event <> 'stage_entered' and stage_id is null)
  )
);

drop trigger if exists email_rules_set_updated_at on public.email_rules;
create trigger email_rules_set_updated_at
  before update on public.email_rules
  for each row execute function public.set_updated_at();

revoke all on table public.email_rules from anon;
grant select, insert, update, delete on table public.email_rules to authenticated, service_role;
alter table public.email_rules enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'email_rules'
      and policyname = 'email_rules_allowlisted_admin_all'
  ) then
    create policy email_rules_allowlisted_admin_all
      on public.email_rules
      for all
      to authenticated
      using (public.is_allowlisted_admin())
      with check (public.is_allowlisted_admin());
  end if;
end $$;

insert into public.email_templates (key, subject, body, active) values
  (
    'application_received',
    'We received your application - Next Layer',
    $received$Hi {{applicant_name}},

Thank you for applying to the {{position_title}} role at Next Layer. We've received your application and our team is reviewing it. We'll be in touch soon with next steps.

Warm regards,
The Next Layer Team$received$,
    false
  ),
  (
    'application_declined',
    'Your Next Layer application update',
    $declined$Hi {{applicant_name}},

Thank you again for your interest in the {{position_title}} role and for the time you put into your application. After careful review, we don't have a position that fits your background at this time. We truly appreciate you considering Next Layer, and we hope you'll keep us in mind for future opportunities.

Warm regards,
The Next Layer Team$declined$,
    false
  )
on conflict (key) do update
  set subject = excluded.subject,
      body = excluded.body;

insert into public.email_rules (template_id, event, stage_id, track_slug, active)
select id, 'form_submitted', null, null, false
from public.email_templates
where key = 'application_received'
  and not exists (
    select 1
    from public.email_rules
    where template_id = public.email_templates.id
      and event = 'form_submitted'
      and stage_id is null
  );

insert into public.email_rules (template_id, event, stage_id, track_slug, active)
select id, 'manual', null, null, false
from public.email_templates
where key = 'application_declined'
  and not exists (
    select 1
    from public.email_rules
    where template_id = public.email_templates.id
      and event = 'manual'
      and stage_id is null
  );
