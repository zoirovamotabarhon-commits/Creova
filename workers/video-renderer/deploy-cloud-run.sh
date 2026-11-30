#!/usr/bin/env bash
set -Eeuo pipefail

# Deploy the CREOVA FFmpeg renderer to Cloud Run.
# Required: gcloud CLI authenticated, billing enabled, and permissions to
# enable APIs, create secrets/service accounts, grant secret access, and deploy.

: "${GOOGLE_CLOUD_PROJECT:?Set GOOGLE_CLOUD_PROJECT to your Google Cloud project ID}"
: "${SUPABASE_URL:?Set SUPABASE_URL to the CREOVA Supabase project URL}"
: "${SUPABASE_SERVICE_ROLE_KEY:?Set SUPABASE_SERVICE_ROLE_KEY in your shell (never commit it)}"
: "${VIDEO_RENDERER_SECRET:?Set VIDEO_RENDERER_SECRET to a long random secret (e.g. openssl rand -hex 32)}"

REGION="${CLOUD_RUN_REGION:-northamerica-northeast1}"
SERVICE="${CLOUD_RUN_SERVICE:-creova-video-renderer}"
RUNTIME_SA_NAME="${CLOUD_RUN_SERVICE_ACCOUNT:-creova-video-renderer}"
RUNTIME_SA="${RUNTIME_SA_NAME}@${GOOGLE_CLOUD_PROJECT}.iam.gserviceaccount.com"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

gcloud config set project "$GOOGLE_CLOUD_PROJECT" >/dev/null
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --project "$GOOGLE_CLOUD_PROJECT"

ensure_secret() {
  local name="$1"
  if ! gcloud secrets describe "$name" --project "$GOOGLE_CLOUD_PROJECT" >/dev/null 2>&1; then
    gcloud secrets create "$name" --replication-policy=automatic --project "$GOOGLE_CLOUD_PROJECT" >/dev/null
  fi
}

if ! gcloud iam service-accounts describe "$RUNTIME_SA" --project "$GOOGLE_CLOUD_PROJECT" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$RUNTIME_SA_NAME" \
    --display-name="CREOVA Video Renderer" \
    --project "$GOOGLE_CLOUD_PROJECT"
fi

ensure_secret "creova-supabase-service-role-key"
ensure_secret "creova-video-renderer-secret"

printf '%s' "$SUPABASE_SERVICE_ROLE_KEY" |
  gcloud secrets versions add creova-supabase-service-role-key --data-file=- --project "$GOOGLE_CLOUD_PROJECT" >/dev/null
printf '%s' "$VIDEO_RENDERER_SECRET" |
  gcloud secrets versions add creova-video-renderer-secret --data-file=- --project "$GOOGLE_CLOUD_PROJECT" >/dev/null

# Grant the dedicated runtime identity access only to the two secrets it needs.
for secret in creova-supabase-service-role-key creova-video-renderer-secret; do
  gcloud secrets add-iam-policy-binding "$secret" \
    --member="serviceAccount:$RUNTIME_SA" \
    --role="roles/secretmanager.secretAccessor" \
    --project "$GOOGLE_CLOUD_PROJECT" >/dev/null
done

# The HTTP endpoint is internet-reachable so Supabase can call it. The /render
# route still requires the high-entropy VIDEO_RENDERER_SECRET bearer token.
# Never put either secret in the mobile app or GitHub.
gcloud run deploy "$SERVICE" \
  --source "$ROOT_DIR" \
  --region "$REGION" \
  --platform managed \
  --service-account "$RUNTIME_SA" \
  --cpu 8 \
  --memory 32Gi \
  --timeout 3600 \
  --concurrency 1 \
  --min 0 \
  --max 2 \
  --set-env-vars "SUPABASE_URL=$SUPABASE_URL,NODE_ENV=production" \
  --set-secrets "SUPABASE_SERVICE_ROLE_KEY=creova-supabase-service-role-key:latest,VIDEO_RENDERER_SECRET=creova-video-renderer-secret:latest" \
  --allow-unauthenticated \
  --project "$GOOGLE_CLOUD_PROJECT"

gcloud run services describe "$SERVICE" \
  --region "$REGION" \
  --project "$GOOGLE_CLOUD_PROJECT" \
  --format='value(status.url)'
