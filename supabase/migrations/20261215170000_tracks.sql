-- Editable position tracks.
-- Safe on the live project: existing positions.track values stay as text slugs.
-- The two original slugs are inserted before the foreign key is added, and any
-- other slug already stored on positions is inserted too, so the key cannot fail
-- on rows that are already there. Tracks are not deleted.

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  active boolean not null default true,
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tracks_slug_lowercase check (slug = lower(slug)),
  constraint tracks_name_not_blank check (length(trim(name)) > 0)
);

create trigger tracks_set_updated_at
  before update on public.tracks
  for each row execute function public.set_updated_at();

revoke all on table public.tracks from anon;
grant select, insert, update, delete on table public.tracks to authenticated, service_role;
alter table public.tracks enable row level security;

create policy tracks_allowlisted_admin_all
  on public.tracks
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

insert into public.tracks (slug, name, active, sort_order) values
  ('consulting', 'Consulting', true, 10),
  ('software_factory', 'Software factory', true, 20)
on conflict (slug) do nothing;

insert into public.tracks (slug, name, active, sort_order)
select
  positions.track,
  initcap(replace(positions.track, '_', ' ')),
  true,
  1000
from public.positions
where not exists (
  select 1 from public.tracks where tracks.slug = positions.track
)
group by positions.track;

alter table public.positions drop constraint positions_track_check;

alter table public.positions
  add constraint positions_track_fkey
  foreign key (track) references public.tracks (slug);
