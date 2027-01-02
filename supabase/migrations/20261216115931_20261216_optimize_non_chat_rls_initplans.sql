-- Optimize non-Chat RLS checks without changing their authorization semantics.
-- Chat tables and policies are intentionally excluded.
DO $$
DECLARE
  item record;
  predicate text := '(COALESCE(((SELECT auth.jwt()) ->> ''is_anonymous'')::boolean, false) = false)';
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('coin_transactions','deny_anonymous_auth_coin_transactions'),
      ('generation_history','deny_anonymous_auth_generation_history'),
      ('profiles','deny_anonymous_auth_profiles'),
      ('project_files','deny_anonymous_auth_project_files'),
      ('projects','deny_anonymous_auth_projects'),
      ('subscriptions','deny_anonymous_auth_subscriptions'),
      ('user_roles','deny_anonymous_auth_user_roles'),
      ('video_studio_job_clips','deny_anonymous_auth_video_studio_job_clips'),
      ('video_studio_jobs','deny_anonymous_auth_video_studio_jobs'),
      ('wallets','deny_anonymous_auth_wallets')
    ) AS policies(tablename, policyname)
  LOOP
    EXECUTE format(
      'ALTER POLICY %I ON public.%I USING (%s) WITH CHECK (%s)',
      item.policyname, item.tablename, predicate, predicate
    );
  END LOOP;
END $$;
