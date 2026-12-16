-- Employment type on a position. Safe to paste into the Supabase SQL editor more than once.
-- Existing rows, including Digital Dev Ops, become intern. This does not change any applicant.

alter table public.positions add column if not exists employment_type text;

update public.positions
set employment_type = 'intern'
where employment_type is null;

update public.positions
set employment_type = 'intern'
where title ilike '%digital dev ops%'
   or slug ilike '%digital-dev-ops%';

alter table public.positions alter column employment_type set default 'intern';

alter table public.positions drop constraint if exists positions_employment_type_check;
alter table public.positions
  add constraint positions_employment_type_check
  check (employment_type in ('intern', 'full_time', 'part_time', 'contract'));

alter table public.positions alter column employment_type set not null;
