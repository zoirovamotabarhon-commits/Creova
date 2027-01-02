-- Make the anonymous-user guard restrictive so it is ANDed with
-- owner-scoped permissive policies. Do not modify Chat tables or policies.
DO $$
DECLARE
  item record;
BEGIN
  FOR item IN
    SELECT *
    FROM (VALUES
      ('coin_transactions', 'deny_anonymous_auth_coin_transactions'),
      ('generation_history', 'deny_anonymous_auth_generation_history'),
      ('profiles', 'deny_anonymous_auth_profiles'),
      ('project_files', 'deny_anonymous_auth_project_files'),
      ('projects', 'deny_anonymous_auth_projects'),
      ('subscriptions', 'deny_anonymous_auth_subscriptions'),
      ('user_roles', 'deny_anonymous_auth_user_roles'),
      ('video_studio_job_clips', 'deny_anonymous_auth_video_studio_job_clips'),
      ('video_studio_jobs', 'deny_anonymous_auth_video_studio_jobs'),
      ('wallets', 'deny_anonymous_auth_wallets')
    ) AS policies(table_name, policy_name)
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I',
      item.policy_name,
      item.table_name
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (COALESCE(((SELECT auth.jwt()) ->> ''is_anonymous'')::boolean, false) = false) WITH CHECK (COALESCE(((SELECT auth.jwt()) ->> ''is_anonymous'')::boolean, false) = false)',
      item.policy_name,
      item.table_name
    );
  END LOOP;
END
$$;

-- Fail the migration if any target table is missing RLS or any restrictive
-- guard was not created.
DO $$
DECLARE
  target text;
  policy_count integer;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'coin_transactions','generation_history','profiles','project_files',
    'projects','subscriptions','user_roles','video_studio_job_clips',
    'video_studio_jobs','wallets'
  ]
  LOOP
    IF NOT (SELECT rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename=target) THEN
      RAISE EXCEPTION 'RLS is not enabled on public.%', target;
    END IF;
    SELECT count(*) INTO policy_count
    FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public'
      AND c.relname=target
      AND p.polname='deny_anonymous_auth_' || target
      AND p.polpermissive=false;
    IF policy_count <> 1 THEN
      RAISE EXCEPTION 'Restrictive anonymous guard missing on public.%', target;
    END IF;
  END LOOP;
END
$$;
