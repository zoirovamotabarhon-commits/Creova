# CREOVA AI — YouTube integration readiness

Date: 2026-12-19
Target branch: `main`

## Current implementation state (2026-12-19)

- CREOVA now has a Content Studio screen, owner-scoped `content_items` storage, and authenticated RSS topic discovery from BBC World, DW, and Al Jazeera.
- YouTube OAuth start/callback/status/disconnect Edge Functions are deployed. Refresh tokens are encrypted with AES-GCM and stored in a service-role-only table; OAuth state is single-use and expires after 10 minutes.
- An authenticated YouTube upload Edge Function is deployed. It accepts only an owner-owned completed CREOVA video from the private `videos` bucket, requires explicit per-video confirmation, uses PRIVATE visibility, and blocks automatic retries after an ambiguous upload result.
- The safe upload endpoint currently caps video size at 128 MiB. Larger files need a dedicated resumable upload worker.
- Google OAuth client credentials and the 32-byte encryption key have not been supplied/configured. Therefore YouTube connection and upload have not been end-to-end tested or activated.
- No paid AI generation, coin debit, or YouTube upload has been triggered during implementation.

## Free implementation boundary

The following work can be prepared in the repository without access to the user's Google account:

1. Define a user-initiated **Connect YouTube** flow using Google OAuth 2.0 authorization-code flow.
2. Request only `https://www.googleapis.com/auth/youtube.upload`; do not request broad Google account scopes.
3. Use a server-side callback and exchange the authorization code on the server. Never ship OAuth client secrets or refresh tokens in the mobile bundle.
4. Store refresh tokens server-side only, encrypted at rest, in a table inaccessible to `anon` and `authenticated`; expose only connection status to the signed-in owner.
5. Provide explicit disconnect/revoke behavior and delete stored tokens on disconnect.
6. Upload only a video the user explicitly selects and confirms. Default privacy to `private`; let the user choose `private`, `unlisted`, or `public` before upload.
7. Support title, description, tags, category, and optional scheduled publication where the YouTube API permits it.
8. Make upload retries resumable/idempotent from the saved YouTube upload session/video ID; never create a duplicate upload automatically after an ambiguous network failure.
9. Do not access or modify Chat data. Do not debit CREOVA coins for YouTube publishing.

## Planned backend contract

Suggested Supabase Edge Functions (not deployed yet):

- `youtube-oauth-start`: authenticated user; creates a short-lived, single-use OAuth state bound to that user; returns Google authorization URL.
- `youtube-oauth-callback`: validates state, exchanges code server-side, stores encrypted tokens, redirects to the app's verified deep link.
- `youtube-connection-status`: returns connected/disconnected and non-secret channel metadata only.
- `youtube-disconnect`: revokes the Google grant where possible and deletes stored tokens.
- `youtube-upload`: authenticated owner; validates completed CREOVA video ownership, metadata, privacy setting, and upload consent; uploads the existing MP4 using resumable upload.

Suggested redirect URI after deployment:

`https://krlvzkfevvgorhwaplcb.supabase.co/functions/v1/youtube-oauth-callback`

This URI must be registered exactly in the Google OAuth client after the callback function is deployed. Do not register it before then.

## Required secrets (must be supplied/configured by the project owner)

- `GOOGLE_YOUTUBE_CLIENT_ID`
- `GOOGLE_YOUTUBE_CLIENT_SECRET`
- `YOUTUBE_TOKEN_ENCRYPTION_KEY` (random server-only key; never commit it)
- Optional app deep-link / redirect allowlist configuration

These are deliberately not fabricated and must never be committed to Git.

## Owner actions that cannot be completed by repository maintenance

1. Create/select a Google Cloud project.
2. Enable YouTube Data API v3.
3. Configure OAuth consent screen, app name, support email, authorized domains, privacy policy, and terms as applicable.
4. Create a Web application OAuth client and register the exact callback URI above after deployment.
5. Supply the OAuth client ID/secret through Supabase Edge Function secrets.
6. Sign in to the intended YouTube channel and grant the requested upload permission.
7. Complete Google's verification/testing requirements if the app is distributed beyond configured test users.

## Acceptance checks before enabling production uploads

- OAuth state is random, single-use, expires quickly, and is bound to the initiating user.
- Callback rejects invalid, expired, replayed, or cross-user state.
- Tokens and upload sessions never appear in client responses, logs, analytics, or source control.
- RLS and server-side ownership checks prevent one user reading or using another user's channel token.
- Upload requires an explicit final confirmation and starts with privacy `private` by default.
- Only completed, owner-owned MP4 files can be uploaded.
- Upload supports resumable transfer, progress, cancellation, and safe recovery from disconnects.
- Disconnect removes the local token record and revokes the Google grant where supported.
- No CREOVA coin charge occurs; no generation is triggered by upload.

## Status

**Preparation only. Not connected and not production-ready.** The integration cannot be activated until the owner completes the Google Cloud/OAuth setup and supplies the secrets. This document does not claim that YouTube upload currently works.
