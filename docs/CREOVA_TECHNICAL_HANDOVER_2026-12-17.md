# CREOVA — Technical handover and release guide

Updated: 2026-12-17

## 1. Project overview

- Mobile client: React Native + Expo SDK 58 + TypeScript.
- Navigation: Expo Router.
- Backend: Supabase Auth, PostgreSQL, Storage, Edge Functions.
- Source of truth: GitHub repository `zoirovamotabarhon-commits/Creova`, branch `main`.
- Supabase project: `krlvzkfevvgorhwaplcb`.
- Do not modify Chat functionality, Chat tables, Chat RLS, Chat Storage policies, or Chat Edge Functions as part of non-Chat maintenance.

## 2. Safe local setup and code checks

Use Node/npm versions compatible with the lockfile and Expo SDK in the repository.

```bash
npm ci
npm run typecheck
npm run lint
npm run audit:navigation
npm test -- --runInBand
deno test supabase/functions/_shared/
```

If `npm ci` reports lockfile drift, stop and inspect the package/lockfile diff before changing dependencies. Do not delete the lockfile as a first response.

Before any Android build, run all checks above. Preview build:

```bash
npx eas-cli@latest login
npx eas-cli@latest config -p android -e preview
npx eas-cli@latest build --platform android --profile preview
```

Production build must be a separate, deliberate release decision after preview testing.

## 3. Environment variables and secrets

Client-visible configuration only:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Server-only values belong in the appropriate secret manager, never in the mobile bundle or Git:
- Supabase service-role/secret keys
- AI provider API keys
- Paddle API/webhook secrets
- Video renderer shared secret
- Any worker credentials

Never commit `.env`, `.env.*`, private keys, access tokens, database passwords, or provider secrets. Do not use `EXPO_PUBLIC_*` for a server secret.

## 4. Supabase operational safety

- Do not replay unmatched historical migrations. Review `docs/supabase-migration-review-2026-12-17.md` first.
- New schema changes should be made as a named migration, committed to `main`, then verified against the live catalog.
- Do not grant client access to internal tables simply to silence an Advisor warning.
- Service-role credentials stay server-side.
- Coin balance changes must go through trusted server-side RPC/Edge Function paths. The client must never write wallet balances directly.
- Refunds must match the original generation debit and remain idempotent.
- Keep Chat tables and policies out of non-Chat security changes.

## 5. Current database/security state

- Wallet, coin ledger, subscription, profile, project, and Video Studio queue tables have RLS enabled.
- Internal `paddle_payment_events`, `rate_limit_counters`, and `vision_analysis_usage` tables deny anon/authenticated SELECT grants; service_role is the intended access path.
- Non-Chat owner policies now reject anonymous-authenticated JWTs. A rollback-only simulation returned zero wallet rows for an anonymous JWT and one own row for a permanent authenticated JWT.
- Remaining Advisor warnings: cron extension policies, Chat tables, `storage.objects`, and Leaked Password Protection. Chat/Storage warnings were not changed; Leaked Password Protection depends on the Supabase Auth plan/feature.
- See the migration review for exact counts and remediation boundaries.

## 6. Coins and payments

- Server/database logic is authoritative for coin costs and balances.
- Every debit/refund should have an idempotency reference.
- Failed generations should refund only against the matching original generation debit.
- Paddle is Sandbox/test-only in the current configuration. Do not enable live checkout or run real transactions without explicit approval.
- Do not enable paid AI provider calls or incur paid API/hosting charges without separate approval.

## 7. Video Studio: current limits and dependencies

- Maximum planned duration: 15 minutes.
- Clip planning target: up to 60 clips at 15 seconds each.
- CREOVA watermark must remain visible in the exported video.
- Per-user aggregate video storage quota: 5 GiB, enforced by a database trigger.
- Current `videos` bucket object limit: 200 MiB. The project-level upload cap is separate and may be lower.
- Manual SRT subtitle support is distinct from automatic speech-to-text/translation.
- The 48 subtitle language codes were previously checked for consistency, but automatic provider transcription/translation is not live until its provider/API dependency is configured.
- Persistent video renderer hosting is not deployed in this free-only state. Final MP4 assembly cannot be called production-live until a worker host is deployed and tested.
- Keep `VIDEO_STUDIO_ENABLED=false` until provider, renderer, cost, and end-to-end approval are complete.
- Keep `VOICE_GENERATION_ENABLED=false` until the provider and cost are approved.

## 8. CI and dependency security snapshot

Latest verified GitHub Actions run: [#49941702126](https://github.com/zoirovamotabarhon-commits/Creova/actions/runs/49941702126).
- Typecheck/lint/test job: success.
- Android release APK job: success; artifact name `creova-release-apk`.
- The APK artifact is retained until 2026-12-31.

The 2026-12-17 npm audit artifact reported 23 moderate findings, zero high, zero critical, and zero low across 1,488 dependency nodes. Suggested automatic fixes include major Expo/Jest Expo downgrades that conflict with the repository's Expo SDK 58 line. Do not run `npm audit fix --force`; resolve only after checking Expo SDK 58 compatibility and rerunning all tests.

## 9. Mobile-device acceptance test

These tests require the actual Android app installed on a physical device. A static code audit or CI build is not a substitute. Record device model, Android version, app build/version, test date, and screenshots/logs for failures.

| Area | Test | Expected result | Status |
|---|---|---|---|
| Camera | Grant permission, capture a photo, cancel, deny permission, then retry | Permission states are handled without crash; captured image appears in the intended flow | Pending physical test |
| Gallery | Select one image, multiple images if supported, cancel selection, deny permission | Correct image is attached; cancel/deny states are handled | Pending physical test |
| Music | Start generation/playback where enabled; pause, resume, stop, background app, reconnect network | No crash; playback state and error messaging remain consistent | Pending physical test/provider |
| Voice | Record, cancel, replay, deny microphone permission, interrupt with incoming call/app background | Clear permission/error state; no orphan recording or crash | Pending physical test/provider |
| Subtitles | Load a valid SRT, malformed SRT, switch language/style/position, toggle off/on, rotate/resize screen | Valid subtitles render; malformed file gives readable error; settings persist as designed | Pending physical test |
| Network | Disable/re-enable Wi-Fi/mobile data during upload or generation | Retry/recovery is clear; no duplicate coin charge; failure refund is verified | Pending physical test |
| Navigation | Tap every tab/button on small and large screens | Correct route, visible hit targets, no dead controls | Static audit passed; device test pending |

Do not mark these device tests as passed until performed on the actual device. The test matrix is ready; the physical-device execution remains outstanding.

## 10. Release gate

Before production:
- [ ] Android preview build completes and artifact is installable.
- [ ] Physical-device acceptance tests above pass.
- [ ] TypeScript, lint, navigation audit, unit tests, and Deno tests pass.
- [ ] Coin debit/refund and duplicate-request tests pass.
- [ ] No Chat regressions; Chat remains unchanged.
- [ ] Provider credentials, usage limits, and costs are approved.
- [ ] Video worker is hosted and final MP4 export is tested end-to-end.
- [ ] Automatic STT/translation is enabled only after provider setup and cost approval.
- [ ] Paddle live payments are enabled only after explicit approval and production webhook verification.
- [ ] Security Advisor findings are reviewed; remaining Chat/Storage/cron/plan findings are not silently waived.
- [ ] Secrets are in server-side secret managers and absent from the client bundle and repository.

## 11. Known blockers — not code defects

- Physical Android tests require a device and user-side interaction.
- Automatic STT/48-language translation and voice generation require approved provider/API access.
- Persistent renderer hosting requires an approved hosting project/service.
- Leaked Password Protection is not available in the current Free-plan setup.
- Supabase project-level upload caps are independent of the 5 GiB per-user quota and the bucket's 200 MiB object setting.

This guide describes the verified state as of the update date. Re-run checks and re-read the live Supabase Advisor before a production release.
