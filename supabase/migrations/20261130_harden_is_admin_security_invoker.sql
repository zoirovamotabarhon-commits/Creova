-- Keep the admin helper as SECURITY INVOKER so RLS remains effective.
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path to 'public'
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
