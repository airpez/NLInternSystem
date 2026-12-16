-- Fill empty AI prompts on the latest Digital Dev Ops draft.
-- Safe to paste more than once. A prompt that already has text is left alone.
-- Scores stay labels. This does not change a stage or send email.

do $do$
declare
  draft_id uuid;
begin
  select r.id into draft_id
  from public.rubrics r
  join public.positions p on p.id = r.position_id
  where r.status = 'draft'
    and (
      p.slug = 'digital-dev-ops-jr'
      or p.slug = 'digital-dev-ops-jr-engineer-intern'
      or p.title ilike 'Digital Dev Ops - Jr. Engineer Intern'
      or p.slug ilike '%digital-dev-ops%'
      or p.title ilike '%digital dev ops%'
    )
  order by case
    when p.slug = 'digital-dev-ops-jr' then 0
    when p.slug = 'digital-dev-ops-jr-engineer-intern' then 1
    when p.title ilike 'Digital Dev Ops - Jr. Engineer Intern' then 2
    else 3
  end, r.version desc
  limit 1;

  if draft_id is null then
    return;
  end if;

  update public.rubric_factors f
  set definition = jsonb_set(coalesce(f.definition, '{}'::jsonb), '{aiPrompt}', to_jsonb(v.prompt::text), true)
  from (
    values
      ('hands_on', $p0$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
Pick the level whose description best matches the evidence. Do not round up.
Never apply a negative level unless you quote a line that supports it.
If this factor is not addressed, use level id none (Nothing technical).
Return that level's id.
Never guess.
Quote one short line.$p0$),
      ('tech_stack', $p1$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
This factor is a count of areas, not a level.
Return how many of the listed areas the documents show. count must be one of 4, 3, 2, 1, 0.
count is the number of areas. Do not return a level id, and do not return the point value.
Do not round up.
If none of the areas are addressed, count is 0.
Never guess.
Quote one short line.$p1$),
      ('availability', $p2$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
Pick the level whose description best matches the evidence. Do not round up.
Never apply a negative level unless you quote a line that supports it.
If this factor is not addressed, use level id not_stated (Not stated).
Return that level's id.
Never guess.
Quote one short line.$p2$),
      ('level_stage', $p3$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
Pick the level whose description best matches the evidence. Do not round up.
Never apply a negative level unless you quote a line that supports it.
If this factor is not addressed, use level id not_stated (Year not stated).
Return that level's id.
Never guess.
Quote one short line.$p3$),
      ('work_auth', $p4$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
Pick the level whose description best matches the evidence. Do not round up.
Never apply a negative level unless you quote a line that supports it.
If this factor is not addressed, use level id unknown (Unknown).
Return that level's id.
Never guess.
Quote one short line.$p4$),
      ('applied_for', $p5$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
Pick the level whose description best matches the evidence. Do not round up.
Never apply a negative level unless you quote a line that supports it.
If this factor is not addressed, use level id full_time_only (Full-time only).
Return that level's id.
Never guess.
Quote one short line.$p5$),
      ('materials', $p6$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
This factor has parts. For each part, pick the level whose description best matches the evidence.
Do not round up.
Never apply a negative level unless you quote a line that supports it.
If Resume (resume) is not addressed, use level id none (None).
If Note (note) is not addressed, use level id generic (Generic).
Never guess.
Quote one short line.$p6$),
      ('liberty', $p7$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
Pick the level whose description best matches the evidence. Do not round up.
Never apply a negative level unless you quote a line that supports it.
If this factor is not addressed, use level id no (Not Liberty).
Return that level's id.
Never guess.
Quote one short line.$p7$),
      ('overqualified', $p8$Score this one factor from the uploaded documents.
Form answers are extra context when they are present.
Pick the level whose description best matches the evidence. Do not round up.
Never apply a negative level unless you quote a line that supports it.
If this factor is not addressed, use level id none (No deduction).
Return that level's id.
Never guess.
Quote one short line.$p8$)
  ) as v(key, prompt)
  where f.rubric_id = draft_id
    and f.key = v.key
    and coalesce(f.definition->>'aiPrompt', '') = '';
end
$do$;
