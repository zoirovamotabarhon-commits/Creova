
create table if not exists public.youtube_oauth_states (
  state_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists youtube_oauth_states_expiry_idx
  on public.youtube_oauth_states (expires_at);

create table if not exists public.youtube_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  channel_id text,
  channel_title text,
  encrypted_refresh_token text not null,
  token_iv text not null,
  granted_scope text not null default '',
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.youtube_oauth_states enable row level security;
alter table public.youtube_connections enable row level security;
revoke all on public.youtube_oauth_states from anon, authenticated;
revoke all on public.youtube_connections from anon, authenticated;
grant all on public.youtube_oauth_states to service_role;
grant all on public.youtube_connections to service_role;
