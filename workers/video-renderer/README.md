# CREOVA long-form video renderer

This worker is the post-production component for long-form Video Studio jobs. It uses FFmpeg to normalize and concatenate generated clips, burn styled ASS subtitles into the image, add the CREOVA watermark, and export MP4.

## Current contract

The renderer accepts a manifest with:
- \`targetDurationSeconds\`: 1–1800
- \`aspectRatio\`: \`16:9\` or \`9:16\`
- \`clips\`: local MP4 paths and actual durations (each source clip must be <=15 seconds)
- \`subtitles.enabled\`, \`subtitles.language\`, \`subtitles.cues\`, and \`subtitles.style\`

A 30-minute timeline made from 15-second source clips needs 120 clips. The renderer verifies that supplied clip durations cover the requested timeline before starting FFmpeg. It normalizes each clip to the selected canvas, frame rate, H.264 and AAC before concatenation, so clips from different provider outputs do not have to share codec parameters.

Subtitle styles support bottom, top, center and custom normalized coordinates, font size, text color, background color/opacity, outline and shadow. The subtitle track is burned into the exported pixels, not merely attached as a separate track. CREOVA is also burned into the exported picture.

## Test

Run from this directory:

\`\`\`sh
npm test
\`\`\`

The tests validate the 30-minute/120-clip manifest, maximum duration, missing clip coverage, aspect-ratio validation, subtitle timing, ASS positioning and timestamp formatting. They do not call Gemini, Google Translate, Supabase Storage or a real FFmpeg render.

## Container

Build with:

\`\`\`sh
docker build -t creova-video-renderer .
\`\`\`

The container includes FFmpeg and DejaVu fonts. It is a rendering component only; it does not yet create the 120 Gemini source clips or transcribe/translate their audio. Those are separate orchestration and speech-to-text steps. The durable queue schema has been added, but the enqueue/dispatcher and transcription integrations still need to be implemented and tested before production deployment. Do not expose the worker publicly without an authenticated job dispatcher.


## Required environment for the HTTP worker

The container's authenticated /render endpoint expects:
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY)
- VIDEO_RENDERER_SECRET (long random secret shared only with a trusted server-side dispatcher)
- Optional PORT (defaults to 8080)

The request body contains generationId, userId, and a manifest. Each clip is supplied as a short-lived signed URL from this same Supabase project's private Storage bucket. The worker rejects URLs from other hosts, checks that the generation belongs to the supplied user before downloading, validates the 30-minute limit, downloads clips, renders the MP4, uploads it with resumable TUS chunks, and stores the final signed URL in that user's generation record.

Deploy the container with a request timeout of up to 60 minutes and CPU allocated during request processing. The Cloud Run URL is internet reachable so Supabase can call it; the `/render` route must be protected by the high-entropy bearer secret. Do not place the worker secret or Supabase service-role key in the mobile app. A durable database queue schema now exists in `supabase/migrations/20261129_video_studio_jobs.sql`. It stores parent jobs and per-clip state, restricts client access to read-only owner-scoped rows, and exposes atomic `SKIP LOCKED` job leasing plus worker heartbeats to the `service_role`. Apply this migration before building the dispatcher. The enqueue Edge Function, clip-generation dispatcher, retry/reaper loop and worker-to-render handoff are not yet implemented; the mobile app must not call `/render` directly and must not hold a request open for a 30-minute job.

## Translation endpoint

Deploy supabase/functions/video-studio-translate and set GOOGLE_TRANSLATE_API_KEY as a Supabase Edge Function secret. The function authenticates the user, checks ownership of the video generation, rate-limits requests, validates the 48 supported language codes, and translates subtitle cues in batches of 100 while preserving their timestamps. It accepts transcript cues; it does not transcribe audio itself. A speech-to-text stage must supply those cues before translation.


## Deploy to Google Cloud Run

The deployment helper in this directory builds the Dockerfile with Cloud Build and deploys the renderer to Cloud Run in `northamerica-northeast1` (Montreal), close to the Supabase project's Canada region.

Prerequisites:
- A Google Cloud project with billing enabled.
- The Google Cloud CLI installed and authenticated (`gcloud auth login`).
- Permissions to enable APIs, deploy Cloud Run, create Secret Manager secrets, and use the Cloud Build service account.
- The Supabase project URL and service-role key, plus a unique renderer bearer secret.

From this directory, run:

```sh
export GOOGLE_CLOUD_PROJECT="YOUR_GCP_PROJECT_ID"
export SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="YOUR_SUPABASE_SERVICE_ROLE_KEY"
export VIDEO_RENDERER_SECRET="$(openssl rand -hex 32)"
bash deploy-cloud-run.sh
```

The script stores the service-role key and renderer secret in Google Secret Manager, then deploys with 8 vCPU, 32 GiB memory, a 60-minute request timeout, concurrency 1, zero minimum instances and a maximum of two instances. These are upper-bound resource settings for long 1080p renders; Cloud Run usage is billable. Review the Google Cloud pricing and set project budgets/alerts before running production workloads.

The Cloud Run service is internet reachable so the Supabase-side dispatcher can call it. The `/render` route requires the high-entropy `VIDEO_RENDERER_SECRET` bearer token and validates the supplied generation/user ownership before processing. The health endpoint returns only service health. Do not put either secret in the app or GitHub. Rotate the renderer secret in Secret Manager and redeploy if it is exposed.

The helper deploys the rendering HTTP service only. It does not create the 120 source clips, schedule/lease queue jobs, or call the renderer from the enqueue function. The dispatcher and speech-to-timed-captions integration remain prerequisites for end-to-end Video Studio. Do not claim a complete production pipeline until those integrations and a real 30-minute render/upload test have passed.

Optional overrides: `CLOUD_RUN_REGION` and `CLOUD_RUN_SERVICE`.
