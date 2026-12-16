# CREOVA — Coin, Paddle, migrations and Android audit
Date: 2026-12-16
Branch: main

## Coin ledger audit
- Verified database uniqueness: one wallet per user; refund credits unique by generation reference; Paddle event IDs are primary keys and Paddle transaction IDs are unique.
- Verified SECURITY DEFINER RPC access: `change_wallet_balance`, `create_generation_with_charge`, and `credit_paddle_coin_purchase` are not executable by anon/authenticated; service_role is the intended caller.
- Ran rollback-only database checks for Paddle replay, duplicate event IDs, duplicate transaction IDs, duplicate generation debit, and duplicate refund. All assertions passed; transactions were rolled back. Follow-up query confirmed no audit test rows remained.
- Applied `harden_coin_rpc_search_path`: privileged coin/generation RPCs now use an empty search_path and remain service_role-only. Re-ran the rollback-only idempotency checks after this migration; they passed.
- Live ledger snapshot: 87 generation debits; no orphan generation debit references. Five failed non-Chat generations (4 image, 1 music) already have matching refunds.
- 18 failed Chat generations do not have refund rows. They are deliberately left untouched because the project instruction is to leave Chat unchanged. No Chat rows, policies, or functions were modified by this audit.
- No duplicate Paddle event IDs, transaction IDs, or refund references were found.

## Paddle webhook audit
- Reviewed raw-body HMAC-SHA256 signature verification, timestamp tolerance, completed-event filtering, UUID/user and Paddle ID validation, one-item package validation, exact price ID/amount/currency matching, and server-only atomic credit RPC.
- The credit RPC uses unique event and transaction keys and a single transaction for event ledger insert plus wallet credit.
- Signature verification was extracted to `supabase/functions/_shared/paddleSignature.ts`; deterministic Deno tests cover valid signatures, changed body rejection, stale timestamps, missing/malformed secrets, and rotated signatures. Coin package tests cover the seven-package catalogue and strict amount/currency matching.
- `paddle-webhook` was deployed as active version 8 with JWT verification disabled (the endpoint performs Paddle HMAC verification itself).
- The Paddle event ledger currently contains zero rows. Therefore no real Paddle webhook delivery or live/sandbox purchase has been proven end-to-end in this audit. Secret values are not exposed by the available Supabase tools, so webhook-secret equality cannot be independently verified here.
- Checkout catalogue is shared by app and webhook source; all seven configured package keys have fixed price IDs and USD amounts.

## Migration reconciliation
- GitHub main contains 45 SQL migration source files; Supabase remote migration ledger contains 23 rows (including three historical entries named `video_studio_jobs`).
- Twenty-four legacy SQL files are not represented as current remote migration-ledger entries. The live schema was checked for the foundational non-Chat objects, including profiles, generation history, wallets, coin transactions, subscriptions, user roles, projects, project files, rate-limit counters, Paddle event ledger, and Video Studio job tables. The storage buckets also exist and are private.
- These legacy files were not blindly replayed: many are foundational or historical migrations whose objects already exist, and some modify Chat. Replaying them could overwrite policies/functions or duplicate side effects.
- Chat-related migration files and Chat tables were not modified.
- New migration `20261216_harden_coin_rpc_search_path.sql` is applied remotely and committed here. It sets an empty search_path on the privileged coin/generation RPCs and reasserts service_role-only execution.

## Android source / build audit
- Reviewed Expo app config, root navigation/auth gate, CI workflow and Android release configuration.
- The existing GitHub Actions run for commit `3d7c6de700834c9b0eacf683285808786db72bbe` passed TypeScript, lint, unit tests, payment Edge Function type checks, renderer tests, and Android Release APK build.
- This confirms source/build checks, not installation or manual testing on a physical Android phone.
- CI no longer runs `npm audit fix` during builds; it now tests the exact committed lockfile for reproducible Android artifacts. The latest CI run for commit `b95df9ae2e4cd58f83c24fd4b683b57bc6774417` passed TypeScript, lint, app unit tests, Deno Paddle/package tests, payment Edge Function type checks, and renderer tests. Android Release APK build was still running at the time this report was updated.

## Remaining verification boundaries
- A real Paddle event is still needed to prove provider-to-webhook-to-wallet delivery.
- Chat refund anomalies are excluded by the explicit Chat freeze.
- Physical Android installation/manual UI testing has not been performed.
- This audit does not enable paid APIs, Video Studio, voice generation, or paid infrastructure.
