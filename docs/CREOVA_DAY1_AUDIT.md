# CREOVA — Main Branch Integration and Day 1 Audit

**Date:** 2026-12-03  
**Repository:** `zoirovamotabarhon-commits/Creova`  
**Main branch baseline:** `c390ca95c09aff89e021c139d21c760e7c3d3eda`  
**RLS hardening PR:** [#6](https://github.com/zoirovamotabarhon-commits/Creova/pull/6)

## Integrated work on main

- The 50-file PR #2 change set was reviewed against main; relevant safe functionality was ported manually. PR #2 was closed as superseded, not merged.
- Music generation retains Lyria Interactions API response parsing and the server-side paid-generation gate.
- Video generation uses the Gemini Omni Interactions API, with model allowlist, ownership/status checks, output-size guard, and `VIDEO_GENERATION_ENABLED` disabled by default.
- Coin refund safeguards remain server-side; client-supplied transaction reasons are not trusted.
- Image, music, and voice service wrappers validate non-empty media URLs.
- Vision quota reservation/release is server-side; image analysis uses Free 10/day, Premium 50/month, Pro 200/month limits.
- Profile has wallet refresh and Paddle Sandbox checkout; live payment mode is not enabled.
- Code Studio and Vision Studio routes reuse implemented screens.
- Supabase JWT settings, server-only environment examples, RPC/table privilege migrations, and Paddle/Vision migrations are in the repository.
- Renderer, subtitle helpers, queue schema/recovery, renderer tests, and the 48-language catalogue are present.
- README no longer directs developers to Replit Secrets.
- AI Chat screen and Chat service files were not changed.

## Latest CI and Android build

Workflow run: [#703 / 47121040105](https://github.com/zoirovamotabarhon-commits/Creova/actions/runs/47121040105)

- TypeScript typecheck: passed.
- ESLint: passed.
- Jest unit tests: passed.
- i18n validation: passed.
- Long-form renderer test: passed.
- Android Release APK build: passed; artifact `creova-release-apk` was uploaded.

## Dependency audit after non-breaking update attempt

The CI job ran `npm audit fix --no-fund` without forcing major upgrades, then generated an audit report and an updated-manifests artifact.

- Critical: 0.
- High: 4.
- Moderate: 5.
- Total: 9.

The updated `package-lock.json` is currently an Actions artifact, not committed to main. The remaining high findings include Expo Router / transitive dependency paths whose available automatic fix requires a major Expo Router 58 upgrade. Do not force that upgrade without an Expo SDK compatibility plan. `@expo/ngrok` and `uuid` still have no direct non-breaking fix in the report.

## Supabase RLS hardening applied and recorded in PR #6

A targeted migration was applied successfully to the connected Supabase project and committed on branch `security/rls-policy-hardening-20261203`.

- Project and project-file ownership policies now apply to `authenticated`, not `PUBLIC`.
- Duplicate legacy PUBLIC policies on profiles were removed; equivalent authenticated policies remain.
- Non-chat policies use `(SELECT auth.uid())` to avoid per-row re-evaluation.
- Chat tables and Storage policies were intentionally left unchanged.
- Supabase performance advisor findings decreased from 29 to 7; the remaining 7 are all on Chat tables and were not modified.
- Supabase security advisor still reports anonymous-policy warnings (13 affected resources) and leaked-password protection disabled; these need separate follow-up and review.

## Remaining blockers — not claimed complete

1. A full manual line-by-line review of every repository file and an independent complete secret scan remain outstanding. This is a targeted code and configuration audit, not a certification that every file is vulnerability-free.
2. Several Edge Functions still need a deeper endpoint-by-endpoint rate-limit, payload-size, ownership, and failure-path review. No blanket claim that all functions are fully hardened is made.
3. The 30-minute video pipeline is not end-to-end: renderer supports up to 1,800 seconds, but provider clip dispatcher, polling/retry scheduler, and automatic queue-to-renderer handoff are not complete/deployed.
4. Speech-to-text currently returns transcript text, not word-level timestamped subtitle cues.
5. Renderer has not been deployed to Cloud Run or another approved host.
6. The live private `videos` bucket remains capped at 200 MiB per object; a larger limit was not applied.
7. No real 30-minute MP4 render, production Storage upload, subtitle burn-in acceptance test, or physical Android device acceptance test has been completed.
8. Paddle Sandbox end-to-end checkout/webhook/coin-credit test remains pending confirmation of Sandbox price IDs and secrets.
9. Leaked Password Protection remains disabled in Supabase Auth.
10. The updated dependency lockfile and remaining npm advisories require follow-up.

## Safety boundaries

- `app/ai-chat.tsx` and Chat service files remain untouched.
- Chat table policies and Storage policies were not changed by the RLS hardening migration.
- Paid Music, Video, translation, and speech-to-text generation remain disabled unless their server-side flags are explicitly enabled.
- No paid provider generation was run.
- No live payment mode was enabled.

**Conclusion:** The latest CI and Android Release build passed. A non-chat RLS hardening migration was applied and recorded in PR #6. CREOVA is not yet production-ready; the remaining blockers above are still open.
