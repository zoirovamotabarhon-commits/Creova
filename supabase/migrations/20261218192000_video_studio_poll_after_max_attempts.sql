-- Keep polling already-submitted provider jobs even after the submission retry cap.
-- The cap applies only to starting new provider interactions, not polling existing ones.
create or replace function public.claim_video_studio_clip(
  p_job_id uuid,
  p_worker_id text,
  p_lease_seconds integer default 300
)
returns setof public.video_studio_job_clips
language plpgsql
security definer
set search_path = ''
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
      and (
        c.provider_interaction_id is not null
        or c.attempt_count < c.max_attempts
      )
      and (
        c.status = 'queued'
        or (
          c.status = 'processing'
          and c.locked_at < now() - make_interval(secs => p_lease_seconds)
        )
      )
    -- Poll in-flight provider jobs first; only submit a new one when needed.
    order by (c.provider_interaction_id is null), c.clip_index
    for update of c skip locked
    limit 1
  )
  update public.video_studio_job_clips c
  set status = 'processing',
      worker_id = trim(p_worker_id),
      locked_at = now(),
      attempt_count = c.attempt_count
        + case when c.provider_interaction_id is null then 1 else 0 end,
      last_error = null
  from candidate
  where c.id = candidate.id
  returning c.*;
end;
$$;

revoke all on function public.claim_video_studio_clip(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_video_studio_clip(uuid, text, integer)
  to service_role;

comment on function public.claim_video_studio_clip(uuid, text, integer) is
  'Atomically leases one Video Studio clip. Polls existing provider interactions even after submission retry cap; attempt_count increments only for new provider interactions.';
