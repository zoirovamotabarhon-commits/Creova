# CREOVA long-form video renderer

This worker is the post-production component for long-form Video Studio jobs. It uses FFmpeg to normalize and concatenate generated clips, burn styled ASS subtitles into the image, add the CREOVA watermark, and export MP4.

## Renderer contract

- `targetDurationSeconds`: 1–900 (maximum 15 minutes).
- `aspectRatio`: `16:9`, `9:16`, or `1:1`.
- `clips`: local MP4 paths and actual durations; each source clip is at most 15 seconds.
- `subtitles`: optional language, timestamped cues and style.

The renderer accepts up to 120 source clips. Source-clip generation is provider-independent and is not performed by this service. The renderer verifies that supplied clip durations cover the requested timeline. It normalizes clips to the selected canvas, frame rate, H.264 and AAC before concatenation.

Subtitle styles support bottom, top, center and custom normalized coordinates, font size, text/background colors, background opacity, outline and shadow. Subtitles and the CREOVA watermark are burned into the exported picture. The watermark is applied to the concatenated final timeline, starts on the first frame, stays visible continuously through the final frame, and is positioned at the bottom-right; it is not an end card and is not restarted per source clip.

## Tests

Run from this directory:

```sh
npm test
```

The unit tests cover the 15-minute/113-clip manifest, maximum duration, the 120-clip safety ceiling, clip coverage, all three aspect ratios, subtitle cue validation, ASS positioning and timestamp formatting. They do not call Gemini, Google Translate, Supabase Storage or run a real FFmpeg render.

## Container

```sh
docker build -t creova-video-renderer .
```

The container includes Node 22, FFmpeg and DejaVu fonts. It renders supplied clips; it does not itself generate the source clips or transcribe audio.

## HTTP worker contract

The authenticated `POST /render` endpoint expects:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`)
- `VIDEO_RENDERER_SECRET` (high-entropy bearer secret)
- optional `PORT` (default 8080)

The request body contains `generationId`, `userId`, and a manifest. Each clip is supplied as a short-lived signed URL from this same Supabase project's private Storage bucket. The worker validates the generation/user ownership before downloading, restricts clip URLs to the configured Supabase host, renders the MP4, uploads via resumable TUS chunks, and saves a signed result URL in the user's generation record.

Never put the service-role key or renderer secret in the mobile app, source code, or GitHub.

## Supabase prerequisites and current limitation

The durable queue schema is in `supabase/migrations/20261129_video_studio_jobs.sql`. The additive `supabase/migrations/20261206_video_studio_max_duration_15_minutes.sql` migration caps jobs at 900 seconds and 60 clips. It defines parent jobs, per-clip state, owner-scoped client reads, atomic job leasing and worker heartbeats. The additive `supabase/migrations/20261130_video_studio_queue_recovery.sql` adds per-clip leases, a service-role-only clip claim RPC, and a service-role-only reaper that marks exhausted jobs and generation records failed. The live database migration was applied and its schema/privileges were verified.

The `videos` bucket is private. The live project has an application-level **5 GiB aggregate quota per user** enforced by the trigger in `supabase/migrations/20261216_video_storage_per_user_5gb_quota.sql`. This quota is not the same as the per-object upload limit: the Supabase Free project currently permits at most **200 MiB per individual object** in this bucket. A user can therefore have up to 5 GiB stored across multiple objects, but a single MP4 larger than 200 MiB can still fail to upload. Raising the per-object and project-wide upload limits requires a compatible Storage plan/settings change; do not assume the 5 GiB user quota overrides those platform limits.

## Translation and transcription

Deploy `supabase/functions/video-studio-translate` and configure `GOOGLE_TRANSLATE_API_KEY` as a Supabase Edge Function secret. It authenticates the user, checks generation ownership, rate-limits requests, validates the 48 supported language codes and translates timestamped subtitle cues in batches of 100 while preserving their timings.

The `speech-to-text` Edge Function now requests timestamped cue objects (`startMs`, `endMs`, `text`) alongside the transcript and validates cue shape before returning them. If the model responds with plain text or omits usable cue timing, `timedSubtitlesAvailable` is false; callers must not fabricate timestamps. It remains disabled unless `SPEECH_TO_TEXT_ENABLED=true` and its provider secret is configured. The `video-studio-translate` function preserves cue timing and persists translated cues, target language and subtitle style into the owning `video_studio_jobs.render_manifest`; the worker forwards that manifest to the renderer. Translation remains disabled unless its explicit enable flag and provider key are configured.

## Optional Cloud Run deployment

The current renderer is deployed to Render in Frankfurt. The optional `deploy-cloud-run.sh` path is not used and requires a separately approved Google Cloud project and billing.

Prerequisites:

- Google Cloud project with billing enabled.
- Google Cloud CLI installed and authenticated.
- Permissions to enable APIs, deploy Cloud Run, create service accounts and Secret Manager secrets, grant secret access, and act as the runtime service account.
- Supabase project URL and service-role key.

From this directory in Google Cloud Shell:

```sh
export GOOGLE_CLOUD_PROJECT="YOUR_GCP_PROJECT_ID"
export SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
read -rsp "Supabase service-role key: " SUPABASE_SERVICE_ROLE_KEY; echo
export SUPABASE_SERVICE_ROLE_KEY
export VIDEO_RENDERER_SECRET="$(openssl rand -hex 32)"
bash deploy-cloud-run.sh
```

The script creates a dedicated runtime service account and grants it access only to the two required Secret Manager secrets. It deploys with 8 vCPU, 32 GiB RAM, a 60-minute request timeout, concurrency 1, zero minimum instances and a maximum of two instances. Cloud Run usage is billable; configure a project budget and billing alerts before production workloads. The service URL is internet reachable so a trusted server-side dispatcher can call it; `/render` still requires the bearer secret.

## Remaining production work

The Render-hosted worker is only a post-production service: it normalizes and concatenates supplied clips, burns subtitles and the CREOVA watermark, and exports MP4. The previous external clip-generation integration has been removed. The worker no longer submits or polls jobs to that provider; it can only finish already-existing legacy Gemini interactions for backward compatibility. New long-form Video Studio jobs are blocked until a replacement AI video provider is explicitly configured. The renderer and queue schema remain available for a future provider. The mobile app now offers 3–15 second clips and 1–15 minute long-form durations; long-form requests use the atomic billed enqueue RPC. Pricing is 650 coins per minute (rounded up per second), enforced by the database rather than trusted client input. The Render service `creova-video-renderer-91ja` is deployed and live; its `/health` endpoint is checked before final handoff. The pg_cron scheduler is active every minute and its Vault token is present. The renderer deployment remains active; the worker no longer invokes the retired provider. End-to-end video generation remains deliberately disabled until the feature flag and test billing mode are explicitly authorized; no live inference or Android video test has been started. Paid generation remains fail-closed until the user separately authorizes activation after the renderer and scheduler are verified.

## Queue dispatcher and recovery

The internal `video-studio-worker` Edge Function is the queue dispatcher. It claims one clip at a time through the service-role-only `claim_video_studio_clip` RPC, submits/polls Gemini background interactions, stores each completed source clip under the user's private `videos/{userId}/{generationId}/clips/` prefix, retries transient failures up to each clip's `max_attempts`, and hands a complete signed-URL manifest to the renderer. Failed jobs close the generation and issue an idempotency-checked coin refund.

The function is intentionally fail-closed. It requires `VIDEO_STUDIO_ENABLED=true` and `VIDEO_RENDERER_SECRET`; the renderer URL is pinned to the verified live Render service. The scheduler authentication token is stored in Supabase Vault as `creova_video_studio_worker_token` (it is not an Edge Function environment variable); the active pg_cron job sends it in `x-video-studio-worker-secret` every minute. The scheduled request timeout is 120 seconds. Before processing the queue, the worker verifies renderer credentials. It does not contact an external clip-generation provider. It checks the renderer's public `GET /health` endpoint only when all clips are ready for final MP4 handoff. If the renderer check fails, it returns `503` before the final MP4 handoff. One invocation advances at most one clip or one render handoff; the trusted scheduler invokes it every minute. **Keep `VIDEO_STUDIO_ENABLED=false` for production.** The app can enqueue only the tightly capped no-coin test path while the flag is false; when the flag is later enabled, normal user requests use the atomic charged RPC. No AI clip-generation provider is currently configured. No provider inference has been initiated by the deployment. The 650-coins-per-minute price is approved in code, but that does not authorize starting billable provider requests.
