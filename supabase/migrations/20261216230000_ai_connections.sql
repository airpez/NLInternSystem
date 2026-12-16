create table if not exists public.ai_connections (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text not null,
  endpoint_url text not null default '',
  label text not null default '',
  key_ciphertext text not null,
  key_last4 text not null,
  active boolean not null default false,
  created_by uuid references public.admins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_connection_events (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.admins(id) on delete set null,
  action text not null,
  connection_id uuid,
  provider text not null default '',
  model text not null default '',
  label text not null default '',
  created_at timestamptz not null default now()
);
