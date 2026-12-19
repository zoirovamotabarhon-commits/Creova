
create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_name text not null default 'TURFA OLAM',
  topic text not null check (char_length(topic) between 3 and 240),
  status text not null default 'idea'
    check (status in ('idea','researching','script_ready','awaiting_review','ready_to_publish','uploaded','rejected','failed')),
  script text not null default '',
  title text not null default '',
  description text not null default '',
  tags text[] not null default '{}',
  source_urls jsonb not null default '[]'::jsonb
    check (jsonb_typeof(source_urls) = 'array'),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  publish_privacy text not null default 'private'
    check (publish_privacy in ('private','unlisted','public')),
  youtube_video_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists content_items_user_created_idx
  on public.content_items (user_id, created_at desc);

create index if not exists content_items_user_status_idx
  on public.content_items (user_id, status, updated_at desc);

alter table public.content_items enable row level security;

drop policy if exists "Users can read own content items" on public.content_items;
create policy "Users can read own content items"
  on public.content_items for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create own content items" on public.content_items;
create policy "Users can create own content items"
  on public.content_items for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own content items" on public.content_items;
create policy "Users can update own content items"
  on public.content_items for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own content items" on public.content_items;
create policy "Users can delete own content items"
  on public.content_items for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.content_items to authenticated;
revoke all on public.content_items from anon;
