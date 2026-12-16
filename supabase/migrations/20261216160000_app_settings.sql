-- App settings. Safe to paste into the Supabase SQL editor more than once.
-- Stores the AI provider, endpoint, and model. API keys stay in the environment.

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists app_settings_set_updated_at on public.app_settings;
create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

revoke all on table public.app_settings from anon;
grant select, insert, update, delete on table public.app_settings to authenticated, service_role;
alter table public.app_settings enable row level security;

drop policy if exists app_settings_allowlisted_admin_all on public.app_settings;
create policy app_settings_allowlisted_admin_all
  on public.app_settings
  for all
  to authenticated
  using (public.is_allowlisted_admin())
  with check (public.is_allowlisted_admin());

insert into public.app_settings (key, value)
values (
  'ai',
  '{"provider":"grok","endpointUrl":"https://api.x.ai/v1","model":"grok-4.7"}'::jsonb
)
on conflict (key) do nothing;

update public.app_settings
set value = jsonb_set(value, '{model}', '"grok-4.7"')
where key = 'ai'
  and value->>'model' = 'grok-3-mini';
