
create table if not exists public.content_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default current_date,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (user_id, usage_date)
);
alter table public.content_ai_usage enable row level security;
revoke all on public.content_ai_usage from anon, authenticated;
grant all on public.content_ai_usage to service_role;

create or replace function public.consume_content_ai_daily_quota(
  p_user_id uuid,
  p_limit integer default 3
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if p_user_id is null or p_limit < 1 or p_limit > 10 then
    return false;
  end if;
  insert into public.content_ai_usage (user_id, usage_date, request_count)
  values (p_user_id, current_date, 1)
  on conflict (user_id, usage_date)
  do update set request_count = public.content_ai_usage.request_count + 1
  where public.content_ai_usage.request_count < p_limit
  returning request_count into v_count;
  return v_count is not null;
end;
$$;
revoke all on function public.consume_content_ai_daily_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_content_ai_daily_quota(uuid, integer) to service_role;
