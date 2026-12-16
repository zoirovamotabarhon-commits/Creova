-- Secure scheduled Video Studio worker using Vault + pg_cron + pg_net.
-- The scheduled worker remains fail-closed while VIDEO_STUDIO_ENABLED is not true.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'creova_video_studio_worker_token',
  'Private authentication token used only by the scheduled CREOVA Video Studio worker'
) as worker_token_secret_id;

create or replace function public.verify_video_studio_worker_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select coalesce(
    p_secret is not null
    and length(p_secret) >= 32
    and p_secret = (
      select ds.decrypted_secret
      from vault.decrypted_secrets ds
      where ds.name = 'creova_video_studio_worker_token'
      limit 1
    ),
    false
  );
$$;

revoke all on function public.verify_video_studio_worker_secret(text) from public, anon, authenticated;
grant execute on function public.verify_video_studio_worker_secret(text) to service_role;

select cron.schedule(
  'creova-video-studio-worker',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://krlvzkfevvgorhwaplcb.supabase.co/functions/v1/video-studio-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-video-studio-worker-secret',
        (select decrypted_secret from vault.decrypted_secrets where name = 'creova_video_studio_worker_token' limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    );
  $job$
);
