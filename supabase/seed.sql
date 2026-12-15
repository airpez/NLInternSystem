-- Fake sample data for local `supabase db reset` and Supabase preview branches.
-- Preview branches may run this file on every seed step. It is idempotent.
-- Production deploy does not run seed.sql. Do not put real applicants or real
-- admin accounts in this file. Add the real allowlist with the SQL in the README
-- after the migration has landed on project ydmslwqghbquqrmsigye.

insert into public.admins (id, email, name, active) values
  ('20000000-0000-4000-8000-000000000001', 'sample.one@nextlayer.us', 'Sample Admin One', true),
  ('20000000-0000-4000-8000-000000000002', 'sample.two@nextlayer.us', 'Sample Admin Two', true),
  ('20000000-0000-4000-8000-000000000003', 'sample.three@nextlayer.us', 'Sample Admin Three', true),
  ('20000000-0000-4000-8000-000000000004', 'sample.four@nextlayer.us', 'Sample Admin Four', true)
on conflict (email) do nothing;

-- Tracks are created by the migration. Repeat the insert so a re-run of this
-- seed still has the two original slugs before positions reference them.
insert into public.tracks (slug, name, active, sort_order) values
  ('consulting', 'Consulting', true, 10),
  ('software_factory', 'Software factory', true, 20)
on conflict (slug) do nothing;

insert into public.positions (
  id, slug, title, track, description, location_note, start_date, length, status,
  formbricks_form_id, public_url, field_map, scoring_config, created_by
) values
  (
    '30000000-0000-4000-8000-000000000001',
    'software-factory-intern',
    'Software Factory Intern',
    'software_factory',
    'Sample software internship used for local development.',
    'Remote, United States',
    '2026-06-01',
    '12 weeks',
    'open',
    'replace-with-formbricks-survey-id-software',
    'https://app.formbricks.com/s/replace-with-formbricks-survey-id-software',
    '{
      "q_name": "name",
      "q_email": "email",
      "q_phone": "phone",
      "q_school": "school",
      "q_grad_date": "grad_date",
      "q_city_state": "city_state",
      "q_us_based": "us_based",
      "q_start_date": "available_start_date",
      "q_hours": "hours_per_week",
      "q_skills": "skills",
      "q_github": "github_url",
      "q_linkedin": "linkedin_url",
      "q_portfolio": "portfolio_url",
      "q_resume": "resume",
      "q_short_1": "short_answer_1",
      "q_short_2": "short_answer_2",
      "position_slug": "position_slug"
    }'::jsonb,
    '{}'::jsonb,
    '20000000-0000-4000-8000-000000000001'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'consulting-intern',
    'Consulting Intern',
    'consulting',
    'Sample consulting internship used for local development.',
    'New York or remote, United States',
    '2026-06-15',
    '10 weeks',
    'open',
    'replace-with-formbricks-survey-id-consulting',
    'https://app.formbricks.com/s/replace-with-formbricks-survey-id-consulting',
    '{
      "q_name": "name",
      "q_email": "email",
      "q_phone": "phone",
      "q_school": "school",
      "q_grad_date": "grad_date",
      "q_city_state": "city_state",
      "q_us_based": "us_based",
      "q_start_date": "available_start_date",
      "q_hours": "hours_per_week",
      "q_skills": "skills",
      "q_github": "github_url",
      "q_linkedin": "linkedin_url",
      "q_portfolio": "portfolio_url",
      "q_resume": "resume",
      "q_short_1": "short_answer_1",
      "q_short_2": "short_answer_2",
      "position_slug": "position_slug"
    }'::jsonb,
    '{}'::jsonb,
    '20000000-0000-4000-8000-000000000001'
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'draft-role',
    'Draft internship',
    'software_factory',
    'A draft position with no form yet.',
    null,
    null,
    '8 weeks',
    'draft',
    null,
    null,
    '{}'::jsonb,
    '{}'::jsonb,
    '20000000-0000-4000-8000-000000000002'
  )
on conflict (slug) do nothing;

insert into public.applicants (
  id, name, email, phone, school, grad_date, city, state, us_based, source,
  github_url, linkedin_url, portfolio_url
) values
  ('40000000-0000-4000-8000-000000000001', 'Sample Applicant 01', 'sample.applicant.01@example.com', '555-010-0001', 'Sample University', 'May 2027', 'Austin', 'TX', true, 'email', 'https://github.com/sample-applicant-01', 'https://www.linkedin.com/in/sample-applicant-01', null),
  ('40000000-0000-4000-8000-000000000002', 'Sample Applicant 02', 'sample.applicant.02@example.com', '555-010-0002', 'Example College', 'May 2026', 'Chicago', 'IL', true, 'email', null, 'https://www.linkedin.com/in/sample-applicant-02', 'https://example.com/sample-applicant-02'),
  ('40000000-0000-4000-8000-000000000003', 'Sample Applicant 03', 'sample.applicant.03@example.com', '555-010-0003', 'Harbor College', 'Dec 2026', 'Seattle', 'WA', true, 'form', 'https://github.com/sample-applicant-03', null, null),
  ('40000000-0000-4000-8000-000000000004', 'Sample Applicant 04', 'sample.applicant.04@example.com', '555-010-0004', 'Example College', 'May 2027', 'London', 'UK', false, 'email', null, null, null),
  ('40000000-0000-4000-8000-000000000005', 'Sample Applicant 05', 'sample.applicant.05@example.com', null, 'State College', 'May 2028', 'Boston', 'MA', null, 'email', null, null, null),
  ('40000000-0000-4000-8000-000000000006', 'Sample Applicant 06', 'sample.applicant.06@example.com', '555-010-0006', 'North Campus', 'May 2026', 'Denver', 'CO', true, 'csv_import', null, null, null),
  ('40000000-0000-4000-8000-000000000007', 'Sample Applicant 07', 'sample.applicant.07@example.com', '555-010-0007', 'Sample University', 'May 2027', 'Atlanta', 'GA', true, 'email', null, 'https://www.linkedin.com/in/sample-applicant-07', null),
  ('40000000-0000-4000-8000-000000000008', 'Sample Applicant 08', 'sample.applicant.08@example.com', '555-010-0008', 'Harbor College', 'May 2026', 'Berlin', 'DE', false, 'email', null, null, null)
on conflict (email) do nothing;

insert into public.applications (
  id, applicant_id, position_id, answers, stage_id, owner_admin_id,
  meets_requirements, requirement_reasons, stage_entered_at, last_activity_at, created_at
) values
  (
    '50000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '{"short_answer_1":"I want to ship internal tools.","hours_per_week":"30"}'::jsonb,
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    true, '[]'::jsonb,
    now() - interval '1 day', now() - interval '2 hours', now() - interval '4 days'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000001',
    '{"short_answer_1":"I have built a small Rails app."}'::jsonb,
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    true, '[]'::jsonb,
    now() - interval '3 days', now() - interval '1 day', now() - interval '6 days'
  ),
  (
    '50000000-0000-4000-8000-000000000003',
    '40000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000002',
    '{"short_answer_1":"I like structured problem solving."}'::jsonb,
    '10000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000001',
    true, '[]'::jsonb,
    now() - interval '5 days', now() - interval '5 hours', now() - interval '9 days'
  ),
  (
    '50000000-0000-4000-8000-000000000004',
    '40000000-0000-4000-8000-000000000004',
    '30000000-0000-4000-8000-000000000001',
    '{}'::jsonb,
    '10000000-0000-4000-8000-000000000001',
    null,
    false, '["Not based in the US"]'::jsonb,
    now() - interval '2 days', now() - interval '2 days', now() - interval '2 days'
  ),
  (
    '50000000-0000-4000-8000-000000000005',
    '40000000-0000-4000-8000-000000000005',
    '30000000-0000-4000-8000-000000000001',
    '{}'::jsonb,
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000003',
    false, '["US-based status is unknown"]'::jsonb,
    now() - interval '4 days', now() - interval '4 days', now() - interval '4 days'
  ),
  (
    '50000000-0000-4000-8000-000000000006',
    '40000000-0000-4000-8000-000000000006',
    '30000000-0000-4000-8000-000000000001',
    '{}'::jsonb,
    '10000000-0000-4000-8000-000000000003',
    null,
    true, '[]'::jsonb,
    now() - interval '6 days', now() - interval '6 days', now() - interval '8 days'
  ),
  (
    '50000000-0000-4000-8000-000000000007',
    '40000000-0000-4000-8000-000000000007',
    '30000000-0000-4000-8000-000000000002',
    '{}'::jsonb,
    '10000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000004',
    true, '[]'::jsonb,
    now() - interval '1 day', now() - interval '3 hours', now() - interval '12 days'
  ),
  (
    '50000000-0000-4000-8000-000000000008',
    '40000000-0000-4000-8000-000000000008',
    '30000000-0000-4000-8000-000000000002',
    '{}'::jsonb,
    '10000000-0000-4000-8000-000000000009',
    '20000000-0000-4000-8000-000000000002',
    false, '["Not based in the US"]'::jsonb,
    now() - interval '8 days', now() - interval '8 days', now() - interval '10 days'
  )
on conflict (id) do nothing;

insert into public.activities (id, application_id, admin_id, actor, type, body, created_at) values
  (
    '60000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'admin',
    'note',
    'Emailed Lee before this tracker existed. Sample note only.',
    now() - interval '2 hours'
  ),
  (
    '60000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'admin',
    'stage_change',
    'Stage changed from New to Screening.',
    now() - interval '3 days'
  ),
  (
    '60000000-0000-4000-8000-000000000003',
    '50000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    'admin',
    'owner_change',
    'Owner set to Sample Admin One.',
    now() - interval '5 hours'
  ),
  (
    '60000000-0000-4000-8000-000000000004',
    '50000000-0000-4000-8000-000000000006',
    null,
    'system',
    'import',
    'Imported from CSV.',
    now() - interval '8 days'
  )
on conflict (id) do nothing;
