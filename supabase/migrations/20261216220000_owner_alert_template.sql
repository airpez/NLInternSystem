insert into public.email_templates (key, subject, body, audience, active)
values (
  'owner_new_applicant_alert',
  '{{applicant_name}} scored {{score}} for {{position_title}}',
  $body${{applicant_name}} applied for {{position_title}}.
Score: {{score}}
{{badge}}
{{reason}}

{{application_url}}$body$,
  'internal',
  true
)
on conflict (key) do nothing;
