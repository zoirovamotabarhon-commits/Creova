# CREOVA Edge Function security review — 2026-12-17

## Scope

Reviewed deployed Supabase Edge Function inventory and source for non-Chat functions. Chat UI/service code, Chat tables, Chat RLS policies, and Chat Edge Functions were not modified.

## Deployed inventory and access controls

| Function | Deployed version | JWT | Review |
|---|---:|---|---|
| `coin-operation` | 9 | Required | Validates user via `auth.getUser`; positive safe-integer JSON amount; UUID reference; refund only for own failed/cancelled generation; server chooses reason. |
| `generation-record` | 10 | Required | User token verified; request rate limit is fail-closed; prompt length capped; paid video/music/voice gates are checked before charge; video clip length constrained. |
| `generation-update` | 7 | Required | Reads/updates only rows owned by caller; terminal states are server-controlled; stale failure path performs idempotent refund. |
| `image-generate` | 6 | Required | Authenticated owner-scoped generation; prompt capped at 10,000 chars; image stored in private generation-assets bucket with signed URL; failure refund path present. |
| `video-generate` | 11 | Required | Owner-scoped generation; disabled paid-generation gate; server recomputes expected coin price; duration/aspect ratio validation; failure refund path. |
| `music-generate` | 8 | Required | Authenticated owner-scoped generation; disabled paid-generation gate; prompt capped at 12,000 chars; generated audio capped at 50 MiB; failure refund path. |
| `voice-generate` | 9 | Required | Authenticated owner-scoped generation; disabled paid-generation gate; text capped at 32,000 chars; voice catalogue and age range constrained. |
| `video-studio-enqueue` | 12 | Required | Disabled gate returns before debit; validates user and generation ownership; validates subtitle language/cues; atomic database charge+queue RPC. |
| `video-studio-worker` | 8 | Disabled at app feature flag | JWT verification is off by design for cron invocation; every POST requires a separate secret verified through a database RPC before work begins. Feature gate is checked after worker authentication and before queue work. |
| `video-studio-translate` | 6 | Required | Disabled paid-translation gate; rate-limited to 10 requests/minute/user; verifies generation and Studio job ownership; validates language codes and cue count. |
| `speech-to-text` | 5 | Required | Disabled paid-transcription gate; verifies user; validates audio MIME and caps decoded input at 15 MiB. |
| `paddle-checkout` | 8 | Required | Explicitly refuses non-Sandbox environment; verifies signed-in user; package key must match committed catalogue. |
| `paddle-webhook` | 8 | Not required | Validates Paddle HMAC over raw request body; checks event/transaction IDs, completed status, user UUID, one-item quantity, price ID and amount; credits through idempotent server RPC. |
| `delete-account` | 7 | Required | Verifies caller identity before deleting only that user's Auth account. |

Chat-related functions `gemini-chat`, `chat-history`, `chat-file`, and `chat-voice-message` were not changed. `vision-analyze` is also a Chat image-analysis backend and was not modified.

## Findings and decisions

### Confirmed controls

- Coin amount coercion is rejected; only positive safe integer JSON numbers pass.
- Refund RPC validates the original debit and prevents duplicate credit.
- Paid video, music, voice, subtitle translation, speech-to-text, and Video Studio queue processing have explicit disabled gates in their respective functions.
- Video Studio worker's `verify_jwt=false` is not an unauthenticated open worker: the handler requires `x-video-studio-worker-secret` and verifies it server-side before checking the disabled flag or processing jobs.
- Paddle checkout is sandbox-only; webhook signature verification is performed before payload parsing/credit.
- Private generated assets use signed URLs rather than public bucket access.

### Deferred finding — Chat image analysis backend

The deployed `vision-analyze` function accepts an `imageUri` and fetches arbitrary HTTP(S) URLs in its server runtime. That creates an SSRF-style risk surface if a signed-in caller supplies a URL targeting an internal or unintended host. No change was made because this function serves Chat image analysis and the explicit scope is to leave Chat functionality untouched. Before enabling or broadening this endpoint, restrict image fetching to an explicit trusted storage host/path (or accept base64 only), reject private/link-local IP ranges after DNS resolution, and disable redirects or revalidate every redirect target. This should be handled in a separately approved Chat-backend security change with regression tests for existing Chat image attachments.

### Operational limitations

- Paid feature flags remain disabled; this review did not invoke paid providers or start generation.
- Paddle live mode was not enabled and no real transaction was attempted.
- Edge Function source review is not a substitute for provider integration tests, mobile-device tests, or runtime load testing.

## CI improvement

The GitHub Actions workflow now additionally type-checks these non-Chat Edge Functions:
- `speech-to-text`
- `video-studio-translate`
- `delete-account`

The existing payment/generation type-check list remains. Chat functions are deliberately excluded from this expansion.
