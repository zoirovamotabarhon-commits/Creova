-- Anonymous Auth users share the authenticated Postgres role.
-- Restrict non-Chat user data to permanent accounts while preserving each
-- table's existing owner-scoped policies. Chat tables and Chat storage are untouched.
do $$
declare
  v_table text;
  v_command text;
  v_policy text;
begin
  -- SELECT-only client tables.
  foreach v_table in array array[
    'wallets','coin_transactions','generation_history','subscriptions',
    'user_roles','video_studio_jobs','video_studio_job_clips'
  ] loop
    v_policy := 'permanent_users_only_select';
    execute format(
      'drop policy if exists %I on public.%I',
      v_policy, v_table
    );
    execute format(
      'create policy %I on public.%I as restrictive for select to authenticated using (coalesce(((select auth.jwt())->>''is_anonymous'')::boolean, false) = false)',
      v_policy, v_table
    );
  end loop;

  -- Tables with owner-scoped CRUD policies.
  foreach v_table in array array['profiles','projects','project_files'] loop
    foreach v_command in array array['select','insert','update','delete'] loop
      v_policy := 'permanent_users_only_' || v_command;
      execute format('drop policy if exists %I on public.%I', v_policy, v_table);
      if v_command = 'select' or v_command = 'delete' then
        execute format(
          'create policy %I on public.%I as restrictive for %s to authenticated using (coalesce(((select auth.jwt())->>''is_anonymous'')::boolean, false) = false)',
          v_policy, v_table, v_command
        );
      elsif v_command = 'insert' then
        execute format(
          'create policy %I on public.%I as restrictive for insert to authenticated with check (coalesce(((select auth.jwt())->>''is_anonymous'')::boolean, false) = false)',
          v_policy, v_table
        );
      else
        execute format(
          'create policy %I on public.%I as restrictive for update to authenticated using (coalesce(((select auth.jwt())->>''is_anonymous'')::boolean, false) = false) with check (coalesce(((select auth.jwt())->>''is_anonymous'')::boolean, false) = false)',
          v_policy, v_table
        );
      end if;
    end loop;
  end loop;
end;
$$;
