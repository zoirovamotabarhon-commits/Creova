# CREOVA — Day 1 Integration and Security Audit

**Date:** 2026-12-03  
**Repository:** `zoirovamotabarhon-commits/Creova`  
**Latest main commit:** `14e18f3a6cd09ba4bcfa0ca7185be61414d47c70`

## Merged to main

- PR #6 — [security: harden non-chat RLS policies](https://github.com/zoirovamotabarhon-commits/Creova/pull/6), merge commit `86d2020539ff4200e6e45f20a4d7538eb07e3b58`.
- PR #7 — [security: limit source video download size](https://github.com/zoirovamotabarhon-commits/Creova/pull/7), merge commit `14e18f3a6cd09ba4bcfa0ca7185be61414d47c70`.
- Earlier PR #5 remains merged with Lyria response parsing and paid Music/Video feature gates.
- PR #2 was closed as superseded after its safe changes were reviewed and ported; it was not merged.

## Main-branch integration

- Music generation uses Lyria Interactions API response parsing and a server-side paid-generation gate.
- Video generation uses Gemini Omni Interactions API, model allowlist, ownership/status checks, and output-size guard.
- Coin refund logic checks that the authenticated user owns the failed generation, uses an exact refund reason, and relies on the database RPC for idempotency.
- Image, music, and voice service wrappers validate non-empty media URLs.
- Vision analysis has authenticated access, bounded image input, and server-side quotas: Free 10/day, Premium 50/month, Pro 200/month.
- Paddle checkout is Sandbox-only; the webhook verifies Paddle HMAC signatures.
- Video renderer accepts up to 1,800 seconds, 120 clips, and includes CREOVA watermarking and subtitle burn-in support.
- Renderer server now caps aggregate downloaded source clips at 5 GiB and enforces the limit while streaming, not only through Content-Length.
- README no longer directs developers to Replit Secrets.
- AI Chat screen and Chat service files were not changed.

## Supabase production updates

The connected Supabase project is `krlvzkfevvgorhwaplcb`.

Successfully deployed and verified active Edge Function versions:

| Function | Active version | Change |
|---|---:|---|
| `coin-operation` | 7 | Blocks client-supplied transaction reason; refunds only failed generations owned by the caller |
| `vision-analyze` | 5 | Requires authenticated user and enforces server-side vision quota |
| `generation-record` | 8 | Removes Vision from coin-generation types; retains rate limiting and Music/Video feature gates |
| `video-generate` | 7 | Updates Gemini Omni model allowlist and output-size guard |
| `paddle-checkout` | 7 | Forces Sandbox; rejects production mode |
| `delete-account` | 7 | Allows account deletion only through POST |

All deployed functions have JWT verification enabled except `paddle-webhook`, which verifies Paddle's signed webhook payload itself. The Chat functions were left unchanged.

### RLS hardening

- Project and project-file ownership policies now target `authenticated`, not `PUBLIC`.
- Duplicate legacy PUBLIC policies on profiles were removed; equivalent authenticated policies remain.
- Non-chat RLS policies use `(SELECT auth.uid())` to avoid per-row re-evaluation.
- Chat tables and Storage policies were deliberately left unchanged.
- Supabase performance advisor findings decreased from 29 to 7; the remaining 7 are exclusively Chat policies.
- A direct `pg_policies` query returned no remaining policies targeting the `PUBLIC` role. Supabase's security advisor still reports 13 anonymous-policy warnings, so its result needs a later refresh/recheck.
- Leaked Password Protection remains disabled in Supabase Auth.

## CI and dependency audit

Workflow run #703 on the previous main baseline completed successfully:
- TypeScript typecheck, ESLint, Jest unit tests, and i18n validation passed.
- Long-form renderer tests passed.
- Android Release APK build passed and produced the `creova-release-apk` artifact.

After the two security PRs were merged, fresh CI runs were started for main. Typecheck/lint/unit tests and renderer validation passed on the PR heads. PR #6's Android Release build failed during Gradle/Maven dependency resolution because remote plugin artifacts could not be found; this was not a TypeScript or application-code failure. PR #7's Android Release job was still running at the time of this report. A fresh main CI run is the final verification for the latest code.

A non-breaking `npm audit fix --no-fund` was run in CI and its report artifact showed:
- Critical: 0.
- High: 4.
- Moderate: 5.
- Total: 9.

The updated `package-lock.json` remains in a CI artifact and is not committed to main. Remaining high findings include Expo Router / transitive dependency paths whose available automatic fix requires a major Expo Router 58 upgrade. Do not force that upgrade without an Expo SDK compatibility plan. `@expo/ngrok` and `uuid` have no direct non-breaking fix in the report.

## Remaining blockers — not claimed complete

1. A full manual line-by-line review of every repository file and an independent complete secret scan remain outstanding. This is a targeted integration/security audit, not a certification that every file is vulnerability-free.
2. The 30-minute video pipeline is not end-to-end: renderer supports 1,800 seconds, but the provider clip dispatcher, polling/retry scheduler, and automatic queue-to-renderer handoff are not complete/deployed.
3. Speech-to-text currently returns transcript text, not word-level timestamped subtitle cues.
4. Renderer has not been deployed to Cloud Run or another approved host. No Google Cloud project ID / deploy context is available in the connected tools.
5. The live private `videos` bucket remains capped at 200 MiB per object; a larger limit was not applied.
6. No real 30-minute AI-generated MP4 render, production Storage upload, subtitle burn-in acceptance test, or physical Android device acceptance test has been completed.
7. Paddle Sandbox end-to-end checkout/webhook/coin-credit test remains pending confirmation of Sandbox price IDs and secrets.
8. Leaked Password Protection remains disabled in Supabase Auth.
9. The updated dependency lockfile and remaining npm advisories require follow-up.

## Safety boundaries

- `app/ai-chat.tsx` and Chat service files remain untouched.
- Chat table policies and Storage policies were not changed.
- Paid Music, Video, translation, and speech-to-text generation remain disabled unless their server-side flags are explicitly enabled.
- No paid provider generation was run.
- No live payment mode was enabled.

**Conclusion:** Core non-chat security corrections were merged and key Supabase Edge Functions were updated. RLS policy hardening is live. CI tests passed; the latest Android build still needs its final main-branch result. CREOVA is not yet production-ready because the end-to-end long-form video pipeline, timestamped subtitles, Cloud Run deployment, larger Storage acceptance, and full file/secret audit remain open.
