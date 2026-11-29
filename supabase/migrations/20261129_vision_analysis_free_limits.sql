-- Free image analysis quotas, enforced atomically on the server.
-- Free: 10 per calendar day. Premium: 50 per calendar month.
-- Pro: 200 per calendar month. No coins are charged.

create table if not exists public.vision_analysis_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_key text not null,
  used_count integer not null default 0 check (used_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_key)
);

alter table public.vision_analysis_usage enable row level security;

revoke all on public.vision_analysis_usage from anon, authenticated;
grant all on public.vision_analysis_usage to service_role;

create or replace function public.reserve_vision_analysis(
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_limit integer;
  v_period_key text;
  v_period_label text;
  v_used integer;
begin
  if p_user_id is null then
    raise exception 'User ID is required.';
  end if;

  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only trusted server-side operations may reserve vision quota.';
  end if;

  select s.plan
    into v_plan
  from public.subscriptions s
  where s.user_id = p_user_id
    and s.status in ('active', 'trialing')
  order by s.updated_at desc
  limit 1;

  v_plan := coalesce(v_plan, 'free');

  if v_plan = 'pro' then
    v_limit := 200;
    v_period_key := 'pro:' || to_char(now() at time zone 'UTC', 'YYYY-MM');
    v_period_label := 'month';
  elsif v_plan = 'premium' then
    v_limit := 50;
    v_period_key := 'premium:' || to_char(now() at time zone 'UTC', 'YYYY-MM');
    v_period_label := 'month';
  else
    v_plan := 'free';
    v_limit := 10;
    v_period_key := 'free:' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
    v_period_label := 'day';
  end if;

  insert into public.vision_analysis_usage (
    user_id, period_key, used_count, updated_at
  )
  values (p_user_id, v_period_key, 1, now())
  on conflict (user_id, period_key)
  do update
    set used_count = public.vision_analysis_usage.used_count + 1,
        updated_at = now()
    where public.vision_analysis_usage.used_count < v_limit
  returning used_count into v_used;

  if v_used is null then
    select u.used_count
      into v_used
    from public.vision_analysis_usage u
    where u.user_id = p_user_id
      and u.period_key = v_period_key;

    return jsonb_build_object(
      'allowed', false,
      'plan', v_plan,
      'limit', v_limit,
      'used', coalesce(v_used, v_limit),
      'period', v_period_label
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'plan', v_plan,
    'limit', v_limit,
    'used', v_used,
    'remaining', greatest(v_limit - v_used, 0),
    'period', v_period_label
  );
end;
$$;

create or replace function public.release_vision_analysis(
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_period_key text;
begin
  if p_user_id is null then
    raise exception 'User ID is required.';
  end if;

  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only trusted server-side operations may release vision quota.';
  end if;

  select s.plan
    into v_plan
  from public.subscriptions s
  where s.user_id = p_user_id
    and s.status in ('active', 'trialing')
  order by s.updated_at desc
  limit 1;

  v_plan := coalesce(v_plan, 'free');

  if v_plan = 'pro' then
    v_period_key := 'pro:' || to_char(now() at time zone 'UTC', 'YYYY-MM');
  elsif v_plan = 'premium' then
    v_period_key := 'premium:' || to_char(now() at time zone 'UTC', 'YYYY-MM');
  else
    v_period_key := 'free:' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
  end if;

  update public.vision_analysis_usage
    set used_count = greatest(used_count - 1, 0),
        updated_at = now()
  where user_id = p_user_id
    and period_key = v_period_key;
end;
$$;

revoke all on function public.reserve_vision_analysis(uuid) from public, anon, authenticated;
revoke all on function public.release_vision_analysis(uuid) from public, anon, authenticated;
grant execute on function public.reserve_vision_analysis(uuid) to service_role;
grant execute on function public.release_vision_analysis(uuid) to service_role;
