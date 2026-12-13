-- Atomic job leases and render ownership for the long-form Video Studio worker.
-- Safe to apply more than once; no provider calls or paid generation are started.

alter table public.video_studio_jobs
  add column if not exists render_worker_id text,
  add column if not exists render_locked_at timestamptz,
  add column if not exists render_attempt_count integer not null default 0,
  add column if not exists render_max_attempts integer not null default 5;

alter table public.video_studio_jobs
  drop constraint if exists video_studio_jobs_render_attempts_check;
alter table public.video_studio_jobs
  add constraint video_studio_jobs_render_attempts_check
  check (render_attempt_count >= 0 and render_max_attempts between 1 and 10);

-- Older queue rows were initially marked processing without a job lease.
-- Make those rows immediately reclaimable by the trusted worker.
update public.video_studio_jobs
set locked_at = coalesce(locked_at, now() - interval '16 minutes'),
    worker_id = null
where status = 'processing' and locked_at is null;

drop function if exists public.claim_video_studio_job(text, integer);

create or replace function public.claim_video_studio_job(
  p_job_id uuid,
  p_worker_id text,
  p_lease_seconds integer default 900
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
  if p_job_id is null then
    raise exception 'A valid job ID is required.';
  end if;
  if p_worker_id is null or length(trim(p_worker_id)) not between 1 and 128 then
    raise exception 'A valid worker ID is required.';
  end if;
  if p_lease_seconds is null or p_lease_seconds not between 30 and 3600 then
    raise exception 'Lease duration must be between 30 and 3600 seconds.';
  end if;

  return query
  with candidate as (
    select j.id
    from public.video_studio_jobs j
    where j.id = p_job_id
      and j.attempt_count < j.max_attempts
      and (
        j.status = 'queued'
        or (
          j.status = 'processing'
          and coalesce(j.locked_at, '-infinity'::timestamptz)
            < now() - make_interval(secs => p_lease_seconds)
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

create or replace function public.claim_video_studio_render(
  p_job_id uuid,
  p_worker_id text,
  p_lease_seconds integer default 900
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
  if p_job_id is null or p_worker_id is null
     or length(trim(p_worker_id)) not between 1 and 128 then
    raise exception 'A valid job and worker ID are required.';
  end if;
  if p_lease_seconds is null or p_lease_seconds not between 60 and 3600 then
    raise exception 'Render lease must be between 60 and 3600 seconds.';
  end if;

  update public.video_studio_jobs j
  set render_worker_id = trim(p_worker_id),
      render_locked_at = now(),
      render_attempt_count = j.render_attempt_count + 1,
      last_error = null
  where j.id = p_job_id
    and j.status = 'processing'
    and j.render_attempt_count < j.render_max_attempts
    and (
      j.render_locked_at is null
      or j.render_locked_at < now() - make_interval(secs => p_lease_seconds)
    )
    and not exists (
      select 1 from public.video_studio_job_clips c
      where c.job_id = j.id and c.status <> 'completed'
    );

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

create or replace function public.complete_video_studio_render(
  p_job_id uuid,
  p_worker_id text,
  p_video_url text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.video_studio_jobs%rowtype;
  v_updated integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted worker access required.';
  end if;
  if p_job_id is null or p_worker_id is null
     or length(trim(p_worker_id)) not between 1 and 128 then
    raise exception 'A valid job and worker ID are required.';
  end if;

  select * into v_job
  from public.video_studio_jobs
  where id = p_job_id
    and status = 'processing'
    and render_worker_id = p_worker_id
  for update;

  if not found then
    return false;
  end if;

  update public.generation_history
  set status = 'completed',
      result_url = nullif(p_video_url, ''),
      completed_at = now(),
      updated_at = now(),
      metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
        'videoUrl', nullif(p_video_url, ''),
        'storagePath', v_job.user_id::text || '/' || v_job.generation_id::text || '/final.mp4',
        'storageBucket', 'videos',
        'finalStorageBucket', 'videos',
        'finalStoragePath', v_job.user_id::text || '/' || v_job.generation_id::text || '/final.mp4',
        'finalDurationSeconds', v_job.target_duration_seconds,
        'aspectRatio', v_job.aspect_ratio,
        'subtitleLanguage', coalesce(v_job.render_manifest #>> '{subtitles,language}', 'en'),
        'subtitlesBurnedIn', coalesce((v_job.render_manifest #>> '{subtitles,enabled}')::boolean, false),
        'watermarkBurnedIn', true,
        'renderer', 'creova-ffmpeg',
        'videoStudioStatus', 'completed'
      )
  where id = v_job.generation_id
    and user_id = v_job.user_id
    and status in ('queued', 'processing');

  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'Generation record could not be completed atomically.';
  end if;

  update public.video_studio_jobs
  set status = 'completed',
      completed_clip_count = planned_clip_count,
      completed_at = now(),
      worker_id = null,
      locked_at = null,
      render_worker_id = null,
      render_locked_at = null,
      last_error = null
  where id = p_job_id;

  return true;
end;
$$;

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
    and coalesce(c.locked_at, '-infinity'::timestamptz)
      < now() - make_interval(secs => p_lease_seconds);

  with failed_jobs as (
    update public.video_studio_jobs j
    set status = 'failed',
        completed_at = now(),
        last_error = coalesce(
          j.last_error,
          'Video Studio worker or renderer exhausted its retry limit.'
        ),
        worker_id = null,
        locked_at = null,
        render_worker_id = null,
        render_locked_at = null
    where j.status = 'processing'
      and (
        (
          j.attempt_count >= j.max_attempts
          and coalesce(j.locked_at, '-infinity'::timestamptz)
            < now() - make_interval(secs => p_lease_seconds)
        )
        or exists (
          select 1 from public.video_studio_job_clips c
          where c.job_id = j.id
            and c.status = 'failed'
            and c.attempt_count >= c.max_attempts
        )
        or (
          j.render_attempt_count >= j.render_max_attempts
          and j.render_locked_at is null
        )
        or (
          j.render_attempt_count >= j.render_max_attempts
          and j.render_locked_at < now() - make_interval(secs => p_lease_seconds)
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

revoke all on function public.claim_video_studio_job(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.claim_video_studio_render(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.complete_video_studio_render(uuid, text, text) from public, anon, authenticated;
revoke all on function public.reap_video_studio_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_video_studio_job(uuid, text, integer) to service_role;
grant execute on function public.claim_video_studio_render(uuid, text, integer) to service_role;
grant execute on function public.complete_video_studio_render(uuid, text, text) to service_role;
grant execute on function public.reap_video_studio_jobs(integer) to service_role;

comment on function public.claim_video_studio_render(uuid, text, integer) is
  'Atomically grants one renderer lease after all source clips are complete.';
comment on function public.complete_video_studio_render(uuid, text, text) is
  'Atomically marks the job and generation complete after renderer upload succeeds.';
