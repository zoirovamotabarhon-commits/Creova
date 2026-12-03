# CREOVA — Main Branch Integration Audit

**Date:** 2026-12-03  
**Repository:** `zoirovamotabarhon-commits/Creova`  
**Target branch:** `main`  
**Source branch reviewed:** `audit/fix-non-chat-modules` (PR #2)

## Result

The 50-file PR change set was compared with the current main branch. Existing main implementations were retained where they already contained the same work or safer follow-up fixes. Conflicting files were not blindly overwritten. The reviewed non-chat changes below were ported to main.

## Integrated changes

- Music generation keeps the Lyria Interactions API response parsing and server-side paid-generation gate.
- Video generation now uses the Gemini Omni Interactions API, with the model allowlist, generation ownership/status checks, output-size guard, and `VIDEO_GENERATION_ENABLED` disabled-by-default gate.
- Coin refunds are restricted to the authenticated owner's failed generation; client-supplied transaction reasons are not trusted.
- Image, music, and voice service wrappers validate that a successful response contains a non-empty media URL.
- Vision analysis quota reservation/release is server-side; image analysis is free of coin charges with Free 10/day, Premium 50/month, Pro 200/month limits.
- Profile has wallet balance refresh and a Paddle Sandbox checkout entry point. The displayed copy does not promise a fixed price; the configured Paddle price remains authoritative.
- Code Studio and Vision Studio routes reuse their implemented screens rather than legacy placeholder panels.
- Supabase function JWT settings, server-only environment variable examples, internal RPC/table privilege migrations, and Paddle/vision migrations are represented in the repository.
- Renderer, subtitle helpers, renderer tests, queue schema/recovery, and the 48-language catalogue were already present on main and were retained.
- Root README no longer directs developers to Replit Secrets.
- CI runs typecheck, lint, unit tests, locale validation, renderer tests, and an npm audit report artifact.

## Safety boundaries

- AI Chat screen and Chat service files were not changed.
- Paid Music and Video generation remain disabled unless their server-side feature flags are explicitly enabled.
- Subtitle translation and speech-to-text remain disabled by default until their usage/cost limits are approved.
- Paddle checkout is restricted to Sandbox in the current Edge Function code. No live payment mode is enabled.
- No paid provider generation was run as part of these repository edits.

## Validation

At the latest previously completed CI run for commit `0908fa512e8573f010482aecb2ec7345ebe23840`:
- TypeScript typecheck: passed.
- ESLint: passed.
- Jest unit tests: passed.
- i18n validation: passed.
- Video renderer syntax/unit tests: passed.
- npm audit JSON report: generated and uploaded as an artifact.

Android Release APK build was still running at that check. Subsequent main commits trigger fresh CI runs; this report must not be read as proof that the latest commit's Android APK has completed.

## Remaining production blockers — not claimed complete

1. The 30-minute pipeline is not end-to-end: the renderer supports up to 1,800 seconds, but provider clip dispatcher, polling/retry scheduler, and automatic queue-to-renderer handoff still need implementation and deployment.
2. Timestamp-aligned speech-to-subtitle generation is not complete; current speech-to-text produces transcript text only.
3. The renderer has not been deployed to Cloud Run or another approved host.
4. The live private `videos` bucket remains capped at 200 MiB per object; no 5 GiB setting is claimed.
5. No real 30-minute MP4 render, production Storage upload, full subtitle burn-in acceptance test, or physical Android device acceptance test has been completed.
6. Paddle Sandbox end-to-end checkout/webhook/coin-credit test still requires confirming Sandbox price IDs and secrets in Supabase.
7. A full manual line-by-line security review of every repository file and an independent complete secret scan remain outstanding. This is a targeted integration audit, not a certification that every file is vulnerability-free.

**Conclusion:** The reviewed non-chat code changes are integrated into `main` where safe, and the latest completed checks passed. CREOVA is not yet production-ready; the blockers above remain open and paid generation remains disabled.
