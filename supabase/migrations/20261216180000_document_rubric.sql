-- Replace the Digital Dev Ops draft rubric with judgment-only factors.
-- Safe to paste into the Supabase SQL editor more than once.
-- Scores stay labels. This does not change a stage, reject anyone, or send email.
-- If the latest "Proposed Dec 15" draft has no saved score, its factors are replaced.
-- If that draft already has a saved score, a new draft version is inserted and the scored one stays.

do $do$
declare
  target_id uuid;
  draft_id uuid;
  fresh_id uuid;
  has_score boolean;
begin
  select p.id into target_id
  from public.positions p
  where p.slug = 'digital-dev-ops-jr'
     or p.title ilike 'Digital Dev Ops - Jr. Engineer Intern'
     or p.slug ilike '%digital-dev-ops%'
     or p.title ilike '%digital dev ops%'
  order by case
    when p.slug = 'digital-dev-ops-jr' then 0
    when p.title ilike 'Digital Dev Ops - Jr. Engineer Intern' then 1
    else 2
  end, p.created_at
  limit 1;

  if target_id is null then
    return;
  end if;

  select r.id into draft_id
  from public.rubrics r
  where r.position_id = target_id
    and r.title = 'Proposed Dec 15'
    and r.status = 'draft'
  order by r.version desc
  limit 1;

  select exists (
    select 1
    from public.applications a
    where a.rubric_id = draft_id
      and (a.total_score is not null or a.score_breakdown is not null)
  ) into has_score;

  if draft_id is not null and not has_score then
    update public.rubrics
    set rules = $rules${"cutoffs":[{"id":"X1","label":"High school student","when":{"type":"factor_level","factorKey":"level_stage","levelId":"high_school"},"effect":{"type":"not_eligible"}},{"id":"X2","label":"Applied for FDE, Founding AI Engineer, or a full-time role without asking for the internship","when":{"type":"factor_level","factorKey":"applied_for","levelId":"full_time_only"},"effect":{"type":"move_to_bank","bank":"FDE bank"}},{"id":"X3","label":"Business-only, no technical work named","when":{"type":"factor_level","factorKey":"hands_on","levelId":"none"},"effect":{"type":"not_eligible"}},{"id":"X4","label":"Cannot start until summer 2027 or later","when":{"type":"factor_level","factorKey":"availability","levelId":"summer_2027"},"effect":{"type":"cap_total","cap":79}}],"flags":[{"id":"outside_us","label":"Outside the US","when":{"type":"factor_level","factorKey":"work_auth","levelId":"needs_visa"}},{"id":"visa","label":"Visa or CPT","when":{"type":"text_contains","terms":["visa","cpt","opt","sponsorship"]}},{"id":"auth_unknown","label":"Work authorization unknown","when":{"type":"factor_level","factorKey":"work_auth","levelId":"unknown"}},{"id":"no_resume","label":"No resume file","when":{"type":"no_resume_file"}}],"tiers":[{"label":"Interview","min":80},{"label":"Maybe","min":65},{"label":"Pass","min":0}],"notEligibleTier":"Not eligible","notEligibleCutoffs":["X1","X3"],"tieBreak":[{"type":"factor","factorKey":"availability"},{"type":"factor","factorKey":"hands_on"},{"type":"earlier_application"}],"switches":[{"id":"score_abroad_same_as_us","label":"Score applicants abroad the same as US","enabled":false,"factorKey":"work_auth"}]}$rules$::jsonb,
        updated_at = now()
    where id = draft_id;
    fresh_id := draft_id;
  else
    insert into public.rubrics (position_id, version, title, status, rules)
    values (
      target_id,
      coalesce((select max(r.version) from public.rubrics r where r.position_id = target_id), 0) + 1,
      'Proposed Dec 15',
      'draft',
      $rules${"cutoffs":[{"id":"X1","label":"High school student","when":{"type":"factor_level","factorKey":"level_stage","levelId":"high_school"},"effect":{"type":"not_eligible"}},{"id":"X2","label":"Applied for FDE, Founding AI Engineer, or a full-time role without asking for the internship","when":{"type":"factor_level","factorKey":"applied_for","levelId":"full_time_only"},"effect":{"type":"move_to_bank","bank":"FDE bank"}},{"id":"X3","label":"Business-only, no technical work named","when":{"type":"factor_level","factorKey":"hands_on","levelId":"none"},"effect":{"type":"not_eligible"}},{"id":"X4","label":"Cannot start until summer 2027 or later","when":{"type":"factor_level","factorKey":"availability","levelId":"summer_2027"},"effect":{"type":"cap_total","cap":79}}],"flags":[{"id":"outside_us","label":"Outside the US","when":{"type":"factor_level","factorKey":"work_auth","levelId":"needs_visa"}},{"id":"visa","label":"Visa or CPT","when":{"type":"text_contains","terms":["visa","cpt","opt","sponsorship"]}},{"id":"auth_unknown","label":"Work authorization unknown","when":{"type":"factor_level","factorKey":"work_auth","levelId":"unknown"}},{"id":"no_resume","label":"No resume file","when":{"type":"no_resume_file"}}],"tiers":[{"label":"Interview","min":80},{"label":"Maybe","min":65},{"label":"Pass","min":0}],"notEligibleTier":"Not eligible","notEligibleCutoffs":["X1","X3"],"tieBreak":[{"type":"factor","factorKey":"availability"},{"type":"factor","factorKey":"hands_on"},{"type":"earlier_application"}],"switches":[{"id":"score_abroad_same_as_us","label":"Score applicants abroad the same as US","enabled":false,"factorKey":"work_auth"}]}$rules$::jsonb
    )
    returning id into fresh_id;
  end if;

  delete from public.rubric_factors where rubric_id = fresh_id;

  insert into public.rubric_factors (rubric_id, sort_order, key, name, max_points, why_it_matters, style, definition)
  select fresh_id, f.sort_order, f.key, f.name, f.max_points, f.why_it_matters, f.style, f.definition
  from (
    values
  (0, 'hands_on', 'Hands-on relevant work', 30, 'Shipped infrastructure plus an AI or automation build is the work this internship needs.', 'pick_one', $jf0${"levels":[{"id":"both","label":"Infrastructure and AI","points":30,"earns":"Built or shipped work showing both infrastructure (Docker, CI/CD, cloud hosting, Linux servers, monitoring) and an AI or automation build (LLM or agent app, workflow automation, data pipeline)."},{"id":"one","label":"One of the two","points":22,"earns":"Shows one of those two, not both."},{"id":"projects","label":"Real projects","points":14,"earns":"Real projects (apps, models, data analysis, tools) but neither infrastructure nor an AI build."},{"id":"coursework","label":"Coursework or a claim","points":6,"earns":"Coursework, one unnamed project, or a general claim."},{"id":"none","label":"Nothing technical","points":0,"earns":"Skills list only, or nothing technical."}]}$jf0$::jsonb),
  (1, 'tech_stack', 'Tech stack match', 15, 'The stack should overlap the tools the team already uses.', 'count', $jf1${"areas":[{"id":"devops","label":"DevOps and cloud","detail":"Docker, CI/CD, AWS, Azure, GCP, Linux, Kubernetes"},{"id":"backend","label":"Python or backend APIs","detail":"Python or backend APIs"},{"id":"ai","label":"AI, ML, or LLM tools","detail":"AI, ML, or LLM tools"},{"id":"automation","label":"Automation or data pipelines","detail":"Workflow automation, data pipelines, or internal tools"}],"countPoints":[{"count":4,"points":15},{"count":3,"points":11},{"count":2,"points":7},{"count":1,"points":3},{"count":0,"points":0}]}$jf1$::jsonb),
  (2, 'availability', 'Availability for a Feb 1 start', 15, 'The internship starts February 1.', 'pick_one', $jf2${"levels":[{"id":"feb","label":"Feb 1 or now","points":15,"earns":"Can start Feb 1 or earlier for the full term, or is available now."},{"id":"part_time","label":"Part time or flexible","points":10,"earns":"Part time only (about 20 hours a week) or flexible."},{"id":"not_stated","label":"Not stated","points":7,"earns":"Start date is not stated."},{"id":"april","label":"April or later","points":4,"earns":"April or later in the spring."},{"id":"summer_2027","label":"Summer 2027 or later","points":0,"earns":"Summer 2027 or later only."}]}$jf2$::jsonb),
  (3, 'level_stage', 'Level or stage', 10, 'The seat is for a current student or a recent graduate.', 'pick_one', $jf3${"levels":[{"id":"early_grad","label":"Master's or grad 2028","points":10,"earns":"Master's student, expected graduation 2028 or earlier, or finished within the last year."},{"id":"later_grad","label":"Grad 2029 or community college","points":8,"earns":"Expected graduation 2029 or later, or community college."},{"id":"not_stated","label":"Year not stated","points":5,"earns":"Student or graduate, year not stated."},{"id":"graduated_earlier","label":"Graduated over a year ago","points":3,"earns":"Graduated more than a year ago."},{"id":"high_school","label":"High school","points":0,"earns":"High school student."}]}$jf3$::jsonb),
  (4, 'work_auth', 'Work authorization', 10, 'The person needs to be able to work in the US. Someone outside the US stays on the list and is flagged.', 'pick_one', $jf4${"levels":[{"id":"authorized","label":"US-based or authorized","points":10,"earns":"US-based or authorized to work in the US."},{"id":"unknown","label":"Unknown","points":5,"earns":"Work authorization is unknown. This level raises the work authorization unknown flag."},{"id":"needs_visa","label":"Needs visa or outside the US","points":0,"earns":"Needs visa, sponsorship, CPT, or OPT, or is outside the US. This level raises the outside the US flag."}]}$jf4$::jsonb),
  (5, 'applied_for', 'Applied for the internship', 5, 'This list is for the internship, not a full-time seat.', 'pick_one', $jf5${"levels":[{"id":"internship","label":"Applied for the internship","points":5,"earns":"Applied for the internship."},{"id":"general","label":"General inquiry","points":3,"earns":"General inquiry, open to an internship, part-time, or entry-level role."},{"id":"full_time_only","label":"Full-time only","points":0,"earns":"Applied for FDE, Founding AI Engineer, or a full-time role only, without asking for the internship."}]}$jf5$::jsonb),
  (6, 'materials', 'Application quality and materials', 10, 'A resume file and a specific note show what the person would actually work on.', 'sum_parts', $jf6${"parts":[{"id":"resume","name":"Resume","levels":[{"id":"file","label":"File attached","points":4,"earns":"Resume file attached."},{"id":"link","label":"Drive link only","points":2,"earns":"Drive link only."},{"id":"none","label":"None","points":0,"earns":"No resume."}]},{"id":"note","name":"Note","levels":[{"id":"specific","label":"Names projects and tools","points":6,"earns":"Names specific projects or tools and what they would work on."},{"id":"some","label":"Some specifics","points":3,"earns":"Some specifics, but broad."},{"id":"generic","label":"Generic","points":0,"earns":"Generic note."}]}]}$jf6$::jsonb),
  (7, 'liberty', 'Liberty bonus', 5, 'Liberty University is a bonus, not a requirement.', 'bonus', $jf7${"levels":[{"id":"yes","label":"Liberty University","points":5,"earns":"Attends or graduated from Liberty University."},{"id":"no","label":"Not Liberty","points":0,"earns":"Does not name Liberty University."}]}$jf7$::jsonb),
  (8, 'overqualified', 'Overqualified deduction', 0, 'A senior engineer is a poor fit for an intern seat. Internships, part-time, and school work do not count.', 'deduction', $jf8${"levels":[{"id":"senior","label":"Five or more years, or a senior title","points":-20,"earns":"Five or more years of full-time engineering, or a senior, lead, staff, or architect title."},{"id":"mid","label":"Three or more years","points":-10,"earns":"Three or more years, or a finished master's plus one or more years of full-time industry engineering."},{"id":"none","label":"No deduction","points":0,"earns":"Otherwise. Internships, part-time, and school work do not count."}]}$jf8$::jsonb)
  ) as f (sort_order, key, name, max_points, why_it_matters, style, definition);
end
$do$;
