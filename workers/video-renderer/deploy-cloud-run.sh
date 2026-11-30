#!/usr/bin/env bash
set -Eeuo pipefail

# Deploy the CREOVA FFmpeg renderer to Cloud Run.
# Required: gcloud CLI authenticated, billing enabled, and the caller allowed
# to enable APIs, create Secret Manager secrets, and deploy Cloud Run services.

: "${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT to your Google Cloud project ID}"
: "${SUPABASE_URL:?Set SUPABASE_URL to the CREOVA Supabase project URL}"
: "${SUPABASE_SERVICE_ROLE_KEY:?Set SUPABASE_SERVICE_ROLE_KEY in your shell (never commit it)}"
: "${VIDEO_RENDERER_SECRET:?Set VIDEO_RENDERER_SECRET to a long random secret (e.g. openssl rand -hex 32)}"

REGION="${CLOUD_RUN_REGION:-northamerica-northeast1}"
SERVICE="${CLOUD_RUN_SERVICE:-creova-video-renderer}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

gcloud config set project "$GOOGLE_CLOUD_PROJECT" >/dev/null
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --project "$GOOGLE_CLOUD_PROJECT"

ensure_secret() {
  local name="$1"
  if ! gcloud secrets describe "$name" --project "$GOOGLE_CLOUD_PROJECT" >/dev/null 2>&1; then
    gcloud secrets create "$name" --replication-policy=automatic --project "$GOOGLE_CLOUD_PROJECT" >/dev/null
  fi
}

ensure_secret "creova-supabase-service-role-key"
ensure_secret "creova-video-renderer-secret"

printf '%s' "$SUPABASE_SERVICE_ROLE_KEY" |
  gcloud secrets versions add creova-supabase-service-role-key --data-file=- --project "$GOOGLE_CLOUD_PROJECT" >/dev/null
printf '%s' "$VIDEO_RENDERER_SECRET" |
  gcloud secrets versions add creova-video-renderer-secret --data-file=- --project "$GOOGLE_CLOUD_PROJECT" >/dev/null

# The HTTP endpoint is internet-reachable so Supabase can call it. The /render
# route still requires the high-entropy VIDEO_RENDERER_SECRET bearer token.
# Never put that token or the service-role key in the mobile application.
gcloud run deploy "$SERVICE" \
  --source "$ROOT_DIR" \
  --region "$REGION" \
  --platform managed \
  --cpu 8 \
  --memory 32Gi \
  --timeout 3600 \
  --concurrency 1 \
  --min 0 \
  --max 2 \
  --no-cpu-throttling \
  --set-env-vars "SUPABASE_URL=$SUPABASE_URL,NODE_ENV=production" \
  --set-secrets "SUPABASE_SERVICE_ROLE_KEY=creova-supabase-service-role-key:latest,VIDEO_RENDERER_SECRET=creova-video-renderer-secret:latest" \
  --allow-unauthenticated \
  --project "$GOOGLE_CLOUD_PROJECT"

gcloud run services describe "$SERVICE" \
  --region "$REGION" \
  --project "$GOOGLE_CLOUD_PROJECT" \
  --format='value(status.url)'
