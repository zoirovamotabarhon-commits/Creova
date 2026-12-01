-- Restrict Video Studio queue tables to read-only owner-scoped client access.
-- Queue writes and worker state transitions must happen through trusted Edge Functions.
REVOKE ALL PRIVILEGES ON TABLE public.video_studio_jobs, public.video_studio_job_clips
  FROM anon, authenticated;
GRANT SELECT ON TABLE public.video_studio_jobs, public.video_studio_job_clips
  TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.video_studio_jobs, public.video_studio_job_clips
  TO service_role;
