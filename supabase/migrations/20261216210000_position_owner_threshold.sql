alter table public.positions
  add column if not exists owner_admin_id uuid references public.admins(id) on delete set null,
  add column if not exists notify_threshold integer;
