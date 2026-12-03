-- Tighten non-chat RLS policies without changing authenticated-user ownership rules.
-- Chat tables and Storage policies are intentionally left unchanged.

-- Profiles already has equivalent authenticated-only policies named
-- "Users can ...". Remove the older duplicate policies that target PUBLIC.
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;

-- Restrict project ownership policies to signed-in users. Anonymous requests
-- never had matching auth.uid(), but PUBLIC unnecessarily exposed the policies
-- to the anon role and triggered the Supabase security advisor.
ALTER POLICY "Users can create own projects"
  ON public.projects TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can delete own projects"
  ON public.projects TO authenticated
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can read own projects"
  ON public.projects TO authenticated
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can update own projects"
  ON public.projects TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can create own project files"
  ON public.project_files TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can delete own project files"
  ON public.project_files TO authenticated
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can read own project files"
  ON public.project_files TO authenticated
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can update own project files"
  ON public.project_files TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Evaluate auth.uid() once per statement instead of once per candidate row.
ALTER POLICY "Users can view own coin transactions"
  ON public.coin_transactions
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can view own generation history"
  ON public.generation_history
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can delete own profile"
  ON public.profiles
  USING ((SELECT auth.uid()) = id);

ALTER POLICY "Users can insert own profile"
  ON public.profiles
  WITH CHECK ((SELECT auth.uid()) = id);

ALTER POLICY "Users can update own profile"
  ON public.profiles
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

ALTER POLICY "Users can view own profile"
  ON public.profiles
  USING ((SELECT auth.uid()) = id);

ALTER POLICY "Users can view own subscription"
  ON public.subscriptions
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can view own role"
  ON public.user_roles
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can view own video studio jobs"
  ON public.video_studio_jobs
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can view own video studio job clips"
  ON public.video_studio_job_clips
  USING (
    EXISTS (
      SELECT 1
      FROM public.video_studio_jobs AS j
      WHERE j.id = video_studio_job_clips.job_id
        AND j.user_id = (SELECT auth.uid())
    )
  );

ALTER POLICY "Users can view own wallet"
  ON public.wallets
  USING ((SELECT auth.uid()) = user_id);
