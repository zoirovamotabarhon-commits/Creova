-- Restrictive guards prevent Supabase anonymous Auth users (role=authenticated,
-- is_anonymous=true) from passing a permissive owner policy via OR semantics.
-- Chat tables and Storage policies are intentionally excluded.
DO $migration$
DECLARE
  v_table text;
  v_policy text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['coin_transactions', 'generation_history', 'profiles', 'project_files', 'projects', 'subscriptions', 'user_roles', 'video_studio_job_clips', 'video_studio_jobs', 'wallets'] LOOP
    v_policy := 'deny_anonymous_auth_' || v_table;
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy, v_table);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (coalesce((auth.jwt() ->> ''is_anonymous'')::boolean, false) = false) WITH CHECK (coalesce((auth.jwt() ->> ''is_anonymous'')::boolean, false) = false)',
      v_policy, v_table
    );
  END LOOP;
END
$migration$;
