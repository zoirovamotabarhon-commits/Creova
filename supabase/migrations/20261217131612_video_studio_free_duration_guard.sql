-- Enforce the Free plan's 2-minute Video Studio maximum in the database.
-- This is a second line of defense: a client or Edge Function cannot enqueue a longer Free job.
create or replace function public.enforce_video_studio_free_duration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
begin
  select s.plan
    into v_plan
  from public.subscriptions s
  where s.user_id = new.user_id
    and s.status in ('active', 'trialing')
  order by s.updated_at desc
  limit 1
  for update;

  if coalesce(v_plan, 'free') = 'free'
     and new.target_duration_seconds > 120 then
    raise exception 'Free plan Video Studio videos are limited to 120 seconds.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_video_studio_free_duration() from public, anon, authenticated;

drop trigger if exists enforce_video_studio_free_duration on public.video_studio_jobs;
create trigger enforce_video_studio_free_duration
before insert or update on public.video_studio_jobs
for each row execute function public.enforce_video_studio_free_duration();
