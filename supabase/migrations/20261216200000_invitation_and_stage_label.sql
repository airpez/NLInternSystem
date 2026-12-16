-- Rename the task_sent stage label and add the invitation template.
-- Safe to paste more than once. The stage key stays task_sent.

update public.stages
set label = 'Communication sent'
where key = 'task_sent'
  and label is distinct from 'Communication sent';

insert into public.email_templates (key, subject, body, audience, active)
values (
  'invitation_to_meet',
  'A short call about {{position_title}}',
  $body$Hi {{first_name}},

I would like to set up a short call to talk about the {{position_title}} role. Reply with a couple of times that work for you.

{{owner_name}}$body$,
  'applicant',
  true
)
on conflict (key) do nothing;
