-- Durable queue for long-form Video Studio jobs.
-- This migration does not start paid generation automatically.
create table if not exists public.video_studio_jobs (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid not null unique references public.generation_history(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 10000),
  target_duration_seconds integer not null check (target_duration_seconds between 1 and 1800),
  aspect_ratio text not null default '16:9' check (aspect_ratio in ('16:9', '9:16')),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed', 'cancelled')),
  planned_clip_count integer not null check (planned_clip_count between 1 and 120),
  completed_clip_count integer not null default 0
    check (completed_clip_count >= 0 and completed_clip_count <= planned_clip_count),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 5 check (max_attempts between 1 and 10),
  worker_id text,
  locked_at timestamptz,
  heartbeat_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  last_error text,
  render_manifest jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists video_studio_jobs_claim_idx
  on public.video_studio_jobs(status, created_at)
  where status in ('queued', 'processing');

create index if not exists video_studio_jobs_user_idx
  on public.video_studio_jobs(user_id, created_at desc);

create table if not exists public.video_studio_job_clips (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.video_studio_jobs(id) on delete cascade,
  clip_index integer not null check (clip_index between 0 and 119),
  prompt text not null check (char_length(prompt) between 1 and 10000),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  provider_interaction_id text,
  storage_path text,
  duration_seconds numeric(6,2) not null check (duration_seconds between 0.1 and 15),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(job_id, clip_index),
  unique(provider_interaction_id)
);

create index if not exists video_studio_job_clips_work_idx
  on public.video_studio_job_clips(job_id, status, clip_index);

alter table public.video_studio_jobs enable row level security;
alter table public.video_studio_job_clips enable row level security;

drop policy if exists "Users can view own video studio jobs"
  on public.video_studio_jobs;
create policy "Users can view own video studio jobs"
  on public.video_studio_jobs for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can view own video studio job clips"
  on public.video_studio_job_clips;
create policy "Users can view own video studio job clips"
  on public.video_studio_job_clips for select to authenticated
  using (
    exists (
      select 1 from public.video_studio_jobs j
      where j.id = job_id and j.user_id = auth.uid()
    )
  );

drop trigger if exists video_studio_jobs_updated_at
  on public.video_studio_jobs;
create trigger video_studio_jobs_updated_at
  before update on public.video_studio_jobs
  for each row execute function public.update_updated_at();

drop trigger if exists video_studio_job_clips_updated_at
  on public.video_studio_job_clips;
create trigger video_studio_job_clips_updated_at
  before update on public.video_studio_job_clips
  for each row execute function public.update_updated_at();

-- A single trusted worker atomically leases one queued or expired job.
create or replace function public.claim_video_studio_job(
  p_worker_id text,
  p_lease_seconds integer default 300
)
returns setof public.video_studio_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted worker access required.';
  end if;
  if p_worker_id is null or length(trim(p_worker_id)) not between 1 and 128 then
    raise exception 'A valid worker ID is required.';
  end if;
  if p_lease_seconds is null or p_lease_seconds not between 30 and 900 then
    raise exception 'Lease duration must be between 30 and 900 seconds.';
  end if;

  return query
  with candidate as (
    select j.id
    from public.video_studio_jobs j
    where j.attempt_count < j.max_attempts
      and (
        j.status = 'queued'
        or (
          j.status = 'processing'
          and j.locked_at < now() - make_interval(secs => p_lease_seconds)
        )
      )
    order by j.created_at
    for update skip locked
    limit 1
  )
  update public.video_studio_jobs j
  set status = 'processing',
      worker_id = trim(p_worker_id),
      locked_at = now(),
      heartbeat_at = now(),
      started_at = coalesce(j.started_at, now()),
      attempt_count = j.attempt_count + 1
  from candidate c
  where j.id = c.id
  returning j.*;
end;
$$;

create or replace function public.heartbeat_video_studio_job(
  p_job_id uuid,
  p_worker_id text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted worker access required.';
  end if;

  update public.video_studio_jobs
  set heartbeat_at = now(),
      locked_at = now()
  where id = p_job_id
    and worker_id = p_worker_id
    and status = 'processing';

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.claim_video_studio_job(text, integer) from public, anon, authenticated;
revoke all on function public.heartbeat_video_studio_job(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_video_studio_job(text, integer) to service_role;
grant execute on function public.heartbeat_video_studio_job(uuid, text) to service_role;

comment on table public.video_studio_jobs is
  'Durable, user-scoped queue for long-form Video Studio generation and rendering.';
comment on table public.video_studio_job_clips is
  'Per-clip generation state for a long-form Video Studio job.';


-- Square output is supported by the long-form renderer as well.
alter table public.video_studio_jobs
  drop constraint if exists video_studio_jobs_aspect_ratio_check;
alter table public.video_studio_jobs
  add constraint video_studio_jobs_aspect_ratio_check
  check (aspect_ratio in ('16:9', '9:16', '1:1'));
