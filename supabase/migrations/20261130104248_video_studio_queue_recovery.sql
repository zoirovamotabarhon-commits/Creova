-- Harden long-form Video Studio queue recovery and per-clip leasing.
-- This migration does not invoke providers or start paid generation.

-- Re-assert the long-form renderer's three supported output formats. This is
-- additive because an already-applied historical migration is not re-run.
alter table public.video_studio_jobs
  drop constraint if exists video_studio_jobs_aspect_ratio_check;
alter table public.video_studio_jobs
  add constraint video_studio_jobs_aspect_ratio_check
  check (aspect_ratio in ('16:9', '9:16', '1:1'));

alter table public.video_studio_job_clips
  add column if not exists worker_id text,
  add column if not exists locked_at timestamptz,
  add column if not exists max_attempts integer not null default 5;

alter table public.video_studio_job_clips
  drop constraint if exists video_studio_job_clips_max_attempts_check;
alter table public.video_studio_job_clips
  add constraint video_studio_job_clips_max_attempts_check
  check (max_attempts between 1 and 10);

create index if not exists video_studio_job_clips_lease_idx
  on public.video_studio_job_clips(job_id, status, locked_at);

-- Atomically lease one clip from a job. Only the trusted server worker may call.
create or replace function public.claim_video_studio_clip(
  p_job_id uuid,
  p_worker_id text,
  p_lease_seconds integer default 300
)
returns setof public.video_studio_job_clips
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted worker access required.';
  end if;
  if p_job_id is null then
    raise exception 'A valid job ID is required.';
  end if;
  if p_worker_id is null or length(trim(p_worker_id)) not between 1 and 128 then
    raise exception 'A valid worker ID is required.';
  end if;
  if p_lease_seconds is null or p_lease_seconds not between 30 and 900 then
    raise exception 'Lease duration must be between 30 and 900 seconds.';
  end if;

  return query
  with candidate as (
    select c.id
    from public.video_studio_job_clips c
    join public.video_studio_jobs j on j.id = c.job_id
    where c.job_id = p_job_id
      and j.status = 'processing'
      and c.attempt_count < c.max_attempts
      and (
        c.status = 'queued'
        or (
          c.status = 'processing'
          and c.locked_at < now() - make_interval(secs => p_lease_seconds)
        )
      )
    order by c.clip_index
    for update of c skip locked
    limit 1
  )
  update public.video_studio_job_clips c
  set status = 'processing',
      worker_id = trim(p_worker_id),
      locked_at = now(),
      attempt_count = c.attempt_count + 1,
      last_error = null
  from candidate
  where c.id = candidate.id
  returning c.*;
end;
$$;

-- Fail jobs whose lease expired after the configured maximum attempts and
-- close their generation record so users are not left with an eternal spinner.
create or replace function public.reap_video_studio_jobs(
  p_lease_seconds integer default 900
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_failed integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted worker access required.';
  end if;
  if p_lease_seconds is null or p_lease_seconds not between 60 and 3600 then
    raise exception 'Lease duration must be between 60 and 3600 seconds.';
  end if;

  update public.video_studio_job_clips c
  set status = 'failed',
      last_error = coalesce(c.last_error, 'Clip worker lease expired after maximum attempts.'),
      worker_id = null,
      locked_at = null
  where c.status = 'processing'
    and c.attempt_count >= c.max_attempts
    and c.locked_at < now() - make_interval(secs => p_lease_seconds);

  with failed_jobs as (
    update public.video_studio_jobs j
    set status = 'failed',
        completed_at = now(),
        last_error = coalesce(
          j.last_error,
          'Video Studio worker lease expired or a clip exhausted its retry limit.'
        ),
        worker_id = null,
        locked_at = null
    where j.status = 'processing'
      and (
        (
          j.attempt_count >= j.max_attempts
          and j.locked_at < now() - make_interval(secs => p_lease_seconds)
        )
        or exists (
          select 1
          from public.video_studio_job_clips c
          where c.job_id = j.id
            and c.status = 'failed'
            and c.attempt_count >= c.max_attempts
        )
      )
    returning j.generation_id
  )
  update public.generation_history g
  set status = 'failed',
      error_message = 'Video Studio job exhausted its retry limit.',
      completed_at = now(),
      updated_at = now()
  where g.id in (select generation_id from failed_jobs)
    and g.status in ('queued', 'processing');

  get diagnostics v_failed = row_count;
  return v_failed;
end;
$$;

revoke all on function public.claim_video_studio_clip(uuid, text, integer)
  from public, anon, authenticated;
revoke all on function public.reap_video_studio_jobs(integer)
  from public, anon, authenticated;
grant execute on function public.claim_video_studio_clip(uuid, text, integer)
  to service_role;
grant execute on function public.reap_video_studio_jobs(integer)
  to service_role;

comment on function public.claim_video_studio_clip(uuid, text, integer) is
  'Atomically leases the next eligible clip for a trusted Video Studio worker.';
comment on function public.reap_video_studio_jobs(integer) is
  'Marks exhausted long-form jobs and their generation records failed.';
