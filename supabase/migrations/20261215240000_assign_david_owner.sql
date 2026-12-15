-- Give every application to David when he is not already the owner.
-- Safe to paste into the Supabase SQL editor more than once.
-- Does nothing if that admin row is missing. Does not delete applicants.

do $$
declare
  david_id uuid;
  david_name text;
begin
  select id, name into david_id, david_name
  from public.admins
  where email = lower('david.pezzoli@nextlayer.us')
    and active = true;

  if david_id is null then
    raise notice 'No active admin david.pezzoli@nextlayer.us; no owners changed';
    return;
  end if;

  insert into public.activities (application_id, admin_id, actor, type, body)
  select applications.id, david_id, 'admin', 'owner_change', 'Owner set to ' || david_name || '.'
  from public.applications
  where applications.owner_admin_id is distinct from david_id;

  update public.applications
  set owner_admin_id = david_id,
      last_activity_at = now()
  where owner_admin_id is distinct from david_id;
end $$;
