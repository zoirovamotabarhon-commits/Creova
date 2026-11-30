# CREOVA — Day 1 Project Audit

**Audit date:** 2026-11-30  
**Repository:** `zoirovamotabarhon-commits/Creova`  
**Audit branch:** `audit/fix-non-chat-modules`  
**Scope:** repository structure, app/build configuration, CI, Supabase configuration, secret-handling indicators, and previously verified backend state.

## Executive result

The project has a working baseline and automated checks, but it is **not production-ready yet**. This audit records verified facts and outstanding blockers; it does not claim that a complete device or production test has passed.

## Verified baseline

- React Native + Expo SDK 57 + Expo Router + TypeScript.
- Package scripts include typecheck, lint, Jest tests, and 48-locale validation.
- Lockfile exists and matches the dependency manifest at the root package declaration.
- EAS configuration defines development, preview APK, and production profiles.
- Android and iOS application identifiers are set to `com.creova.app`.
- GitHub Actions CI includes dependency installation, i18n validation, TypeScript, lint, unit tests, renderer tests, and an Android Release APK job.
- Supabase config on the audit branch enables JWT verification for the listed Edge Functions, including Video Studio and speech-to-text functions.
- Prior live Supabase verification recorded 16 active Edge Functions and service-role-only access to the video queue lease/recovery RPCs.
- Prior live verification confirmed that the video aspect-ratio constraint allows `16:9`, `9:16`, and `1:1`.

## Findings and actions

| Area | Finding | Status |
|---|---|---|
| Documentation | Root README contained obsolete Replit Secrets instructions although the current workflow is GitHub/Supabase/EAS based. | Corrected in this audit branch |
| Secret handling | Targeted GitHub code searches found references to secret environment-variable names, not evidence of a literal API key. This is not a full secret scan. | Limited check only |
| CI | i18n and Video Renderer checks passed on the latest recorded PR head. Android Release was still in progress at audit time. | Partially verified |
| Build | An APK build result and installation on a physical Android device were not confirmed in this audit. | Open |
| Supabase | Live project functions and queue recovery permissions were checked in the prior backend work. Two server-only usage tables had unnecessary direct grants to `anon` and `authenticated`; those grants were revoked and verified, while `service_role` retains access. | Hardened and verified |
| Storage | The private `videos` bucket still has a 200 MiB per-object limit; a 5 GiB limit was not applied. | Open |
| Hosting | No Google Cloud project exists yet; Cloud Run is not deployed. Railway connection/deployment is not confirmed. | Open |
| Video pipeline | The queue lease/recovery RPCs exist, but a complete provider dispatcher, timed polling, automatic renderer handoff, and 30-minute MP4 export have not been demonstrated. | Open |
| Subtitles | 48-language translation support exists; timestamped speech-to-subtitle alignment is not complete. | Open |
| Payments | International payment provider integration and production verification remain outstanding. | Open |
| Paid AI usage | Short-video generation and subtitle translation now require explicit server-side enable flags (`VIDEO_GENERATION_ENABLED=true`, `VIDEO_STUDIO_TRANSLATION_ENABLED=true`). Both remain off unless separately approved and cost-limited. | Safe default added |

## Security notes

- Keep Supabase service-role keys, provider API keys, renderer secrets, payment secrets, and database passwords server-side.
- Mobile builds may contain only public client configuration such as the Supabase URL and publishable key.
- Keep JWT verification enabled for protected Edge Functions and continue enforcing authorization inside the function.
- Auth leaked-password protection was previously reported disabled; availability depends on the Supabase plan and dashboard settings.
- Do not change Chat modules as part of this audit; they are explicitly out of scope.

## Paid usage safety

- `video-generate` refuses new paid video creation unless `VIDEO_GENERATION_ENABLED=true` is explicitly configured as a Supabase Edge Function secret.
- `video-studio-translate` refuses paid translation unless `VIDEO_STUDIO_TRANSLATION_ENABLED=true` is explicitly configured.
- Both guarded functions were deployed to the live Supabase project as version 2 with JWT verification still enabled.
- Speech-to-text and long-form enqueue retain their existing disabled-by-default guards.
- These flags are intentionally not enabled. No provider call was made as part of this code change.
- Revoked `PUBLIC`, `anon`, and `authenticated` table privileges on `rate_limit_counters` and `vision_analysis_usage`; verified that only `service_role` retains direct table privileges.

## Test evidence available at audit time

Previously verified PR head: `a762f1688ebfc445f81423c32c3bdb97ab2ae777`. Subsequent paid-usage guard changes have been committed to the audit branch and are awaiting their own CI results.

- i18n Validation Check: passed (run 46403668853).
- Video Renderer Validation: passed (run 46403668825).
- CI / Android Release: passed (run 46403668635).

The GitHub Actions checks above passed for this commit. They do not substitute for a physical-device acceptance test, a live 30-minute render, or a production Storage upload.

## Day 1 execution status

The inventory/audit work is recorded, but **Day 1 implementation and acceptance are still in progress**. The user explicitly requires the identified non-chat blockers to be fixed and verified rather than merely documented.

- [x] Identify app framework, runtime, and package scripts.
- [x] Inspect app/EAS/TypeScript configuration.
- [x] Inspect CI workflow and recorded check states.
- [x] Review known Supabase function configuration and backend checks.
- [x] Record security, storage, hosting, video, subtitle, and payment blockers.
- [x] Remove obsolete Replit setup guidance from the README.
- [x] Publish the audit report.
- [x] Verify i18n, renderer, and Android Release GitHub Actions checks on the latest recorded PR head.
- [x] Add explicit server-side opt-in guards for paid short-video generation and paid subtitle translation.
- [x] Deploy both guarded Edge Functions to Supabase and verify ACTIVE version 2 with JWT verification.
- [x] Revoke and verify removal of client-role grants on the two server-only usage tables.
- [ ] Complete and verify the non-chat fixes required for Day 1; do not close Day 1 based on documentation alone.
- [ ] Run full secret scanning and review production secret configuration.
- [ ] Verify the relevant non-chat flows on a physical Android device.
- [ ] Demonstrate the actual 30-minute render, subtitle timing, Storage upload, and final MP4 retrieval.

**Conclusion:** Day 1 is **not complete**. The repository audit and CI checks are recorded, but the implementation/acceptance criteria remain open. No production deployment or end-to-end 30-minute video success is claimed.

## Paddle Sandbox coin payments — prepared 2026-11-30

- Added `paddle-checkout` Edge Function (JWT required). It creates a transaction only against the Paddle Sandbox API and rejects live mode.
- Added `paddle-webhook` Edge Function (JWT disabled only for the provider callback). It verifies the raw request body using Paddle's `Paddle-Signature`, checks the five-second timestamp tolerance, accepts only `transaction.completed`, and validates the configured price/package before crediting.
- Added `paddle_payment_events` and `credit_paddle_coin_purchase`. The event/transaction deduplication record and wallet credit are atomic; the table and RPC are not available to anon/authenticated clients.
- Applied migration `paddle_coin_payments` to the live Supabase project and verified the table, RLS, and service-role-only RPC grant.
- Deployed `paddle-checkout` as ACTIVE version 2 and `paddle-webhook` as ACTIVE version 1; `paddle-checkout` has JWT verification enabled and `paddle-webhook` is public only because it verifies Paddle's signature itself.
- Added a client service wrapper at `services/payments/paddle.ts` and a Sandbox setup guide at `docs/PADDLE_SANDBOX_SETUP.md`.
- **Not yet end-to-end tested:** Paddle Sandbox API key, webhook destination secret, Sandbox price IDs, package mapping, and (if no default is configured) the approved checkout URL must be entered in Supabase Edge Function Secrets. The mobile wallet UI is not yet wired to launch the checkout. No payment was taken and no coins were credited.
- The planned first package remains 100 coins for USD $20, but the actual Paddle Sandbox price ID must be created in the user's Paddle account and entered in the server-side package map.
- Keep `PADDLE_ENVIRONMENT=sandbox`; do not enable live payments until the account is approved, live products/prices are configured, and the user explicitly approves activation.
