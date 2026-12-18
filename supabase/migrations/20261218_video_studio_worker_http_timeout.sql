-- Give the queued worker enough time for a Hugging Face status poll or a
-- short final render handoff. pg_net remains asynchronous; pg_cron still ticks
-- once per minute and the worker's database leases prevent duplicate processing.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'creova-video-studio-worker' limit 1),
  command := $worker$
    select net.http_post(
      url := 'https://krlvzkfevvgorhwaplcb.supabase.co/functions/v1/video-studio-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-video-studio-worker-secret',
        (select decrypted_secret from vault.decrypted_secrets where name = 'creova_video_studio_worker_token' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    );
  $worker$
);
