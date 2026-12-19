# CREOVA AI — YouTube integration readiness

Date: 2026-12-19
Target branch: `main`

## Implemented

- Content Studio provides an owner-scoped content planner and draft editor.
- Authenticated RSS topic discovery currently reads BBC World, DW, and Al Jazeera feeds. Results are unverified leads, not factual verification.
- YouTube OAuth start/callback/status/disconnect Edge Functions are deployed.
- OAuth state is random, single-use, user-bound, and expires after 10 minutes.
- Refresh tokens are encrypted with AES-GCM and stored in tables inaccessible to `anon` and `authenticated`; only service-role functions can access them.
- YouTube upload endpoint is deployed. It requires explicit confirmation, an owner-owned completed CREOVA video in the private `videos` bucket, and a content item in review state.
- Upload privacy is enforced as `private`. The endpoint accepts files up to 128 MiB and does not automatically retry an ambiguous upload; it marks the item `upload_unknown` to avoid duplicate publication.

## Not yet activated or verified

- Google OAuth client credentials and encryption key are not configured.
- No YouTube channel is connected.
- No successful completed video is currently available for an end-to-end upload test.
- OAuth and upload have not been end-to-end tested.
- Larger-than-128-MiB uploads and persistent resumable recovery are not implemented.
- Claude/GPT provider adapter is deployed but disabled by default. No provider key is configured and no paid LLM call has been made.
- Automatic recurring publishing is not enabled. Every upload remains a per-video user-confirmed action.

## Required Supabase Edge Function secrets

- `CONTENT_AI_ENABLED` — must remain `false` until explicit owner approval
- `CONTENT_AI_PROVIDER` — `openai`, `anthropic`, or `dual` (GPT drafts, Claude reviews)
- `OPENAI_API_KEY` and `OPENAI_CONTENT_MODEL` — only if GPT is explicitly approved
- `ANTHROPIC_API_KEY` and `ANTHROPIC_CONTENT_MODEL` — only if Claude is explicitly approved
- `GOOGLE_YOUTUBE_CLIENT_ID`
- `GOOGLE_YOUTUBE_CLIENT_SECRET`
- `GOOGLE_YOUTUBE_REDIRECT_URI` — exact callback URL below
- `YOUTUBE_TOKEN_ENCRYPTION_KEY` — base64-encoded random 32-byte key
- Optional: `CREOVA_YOUTUBE_DEEP_LINK` — defaults to `creova://content-studio`

Never commit these values or expose them in the mobile app.

## OAuth setup still required from the owner

1. Create/select a Google Cloud project.
2. Enable YouTube Data API v3.
3. Configure the OAuth consent screen and allowed test users as required by Google.
4. Create a Web application OAuth client.
5. Register this exact authorized redirect URI:

`https://krlvzkfevvgorhwaplcb.supabase.co/functions/v1/youtube-oauth-callback`

6. Add the four required secrets in Supabase Edge Function secrets.
7. Connect the intended YouTube channel from CREOVA and grant the requested YouTube upload/read-only scopes.

## Security and product constraints

- Chat tables, functions, policies, and UI are out of scope and must remain untouched.
- YouTube tokens are never returned to the app.
- Upload accepts only a completed video owned by the authenticated user and stored under that user's path in the private `videos` bucket.
- Each upload requires a separate confirmation in CREOVA.
- Upload privacy is currently forced to `private`; public/unlisted publishing is not enabled.
- Upload does not trigger generation and does not debit CREOVA coins.
- If the upload result is ambiguous, CREOVA blocks retry until the channel is checked manually.

## Remaining engineering work

- End-to-end OAuth test after secrets are configured.
- Test private upload using a completed sample video.
- Add durable resumable upload-session recovery for larger files.
- Add explicit privacy choice only with matching confirmation UI and server validation.
- Add a channel archive sync for duplicate-topic checks after YouTube read permission is granted.
- Add provider-independent LLM adapters for Claude/GPT, but activate them only after the owner supplies keys and approves any paid usage.
