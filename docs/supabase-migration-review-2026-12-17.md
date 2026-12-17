# Supabase migration review — 2026-12-17

## Scope and safety

- Live project: `krlvzkfevvgorhwaplcb`.
- Reviewed all 24 SQL files previously unmatched between GitHub `main` and the Supabase migration ledger.
- No unmatched SQL file was bulk-replayed.
- Chat tables, Chat migrations, Chat storage policies, Chat data, and Chat Edge Functions were not changed.
- One safe non-Chat RLS correction was applied as migration `20261217004658_restrict_anonymous_auth_non_chat_owner_policies` and its source is committed alongside this report.

## File-by-file results

| # | GitHub SQL file | Finding |
|---:|---|---|
| 1 | `001_profiles.sql` | Legacy bootstrap. `profiles` exists with RLS and owner-only policies. The current policy predicates were tightened to reject anonymous-auth JWTs. Do not replay the bootstrap. |
| 2 | `002_generation_history.sql` | Legacy bootstrap. `generation_history` exists with RLS; client policy is owner-scoped read-only. Server writes remain service-side. |
| 3 | `003_wallets.sql` | Legacy bootstrap. Wallet table, signup trigger, and one-wallet-per-user structure exist. Client balance writes are not granted. |
| 4 | `004_coin_transactions.sql` | Ledger table and owner-scoped read policy exist. Client writes are not granted. |
| 5 | `005_subscriptions.sql` | Subscription table and owner-scoped read policy exist; state changes remain server-controlled. |
| 6 | `006_admin_roles.sql` | Role table and own-role read policy exist. Live `is_admin()` is SECURITY INVOKER; no client role-write policy is present. |
| 7 | `007_coin_operations.sql` | Live `change_wallet_balance` is SECURITY DEFINER with empty search_path and service_role-only EXECUTE. Current body also includes idempotent generation-debit retry handling. |
| 8 | `008_production_integrity.sql` | `projects` and `project_files` exist with RLS and owner-scoped policies. Their predicates are now explicitly non-anonymous. |
| 9 | `20260905_atomic_coin_transaction.sql` | Rate-limit table and batch coin RPC exist. Both RPCs have service_role-only EXECUTE and empty search_path in the live database. |
| 10 | `20260912_create_generation_with_charge.sql` | Live RPC exists, is service_role-only, and uses empty search_path. Its current implementation is newer than this historical file and includes subscription/feature-limit logic. |
| 11 | `20260912_create_storage_buckets.sql` | Private `generation-assets` and `videos` buckets exist. Current limits: generation-assets 50 MiB; videos 200 MiB. Chat-files is private and remains outside this change scope. |
| 12 | `20260923_signup_bonus_vision_and_limits.sql` | Live signup-wallet trigger grants a one-time 15-coin bonus; live generation function accepts `vision` and applies plan usage rules. |
| 13 | `20260928_subscription_feature_limits.sql` | The current live generation RPC contains feature-specific plan limits and locks the subscription row before checking usage. Historical SQL must not be replayed over the newer function. |
| 14 | `20261006_ai_assistant_foundation.sql` | Chat-only schema and policies. Reviewed as out of scope; not changed or replayed. |
| 15 | `20261008_chat_voice_messages.sql` | Chat-only audio columns and Storage policies. Not changed or replayed. |
| 16 | `20261013_chat_user_images.sql` | Chat-only image attachment column and MIME configuration. Not changed or replayed. |
| 17 | `20261014_chat_files.sql` | Chat-only file bucket, columns, and Storage policies. Not changed or replayed. |
| 18 | `20261015_chat_audio_wav.sql` | Chat voice MIME configuration. Not changed or replayed. |
| 19 | `20261016_chat_history_integrity.sql` | Chat trigger/index restoration. Not changed or replayed. |
| 20 | `20261018_chat_messages_generation_id.sql` | Chat message generation link/index. Not changed or replayed. |
| 21 | `20261129_restrict_internal_rpc_execution.sql` | Live ACLs match the intended service_role-only access for rate-limit and batch coin RPCs. The effect exists although this filename is not in the migration ledger. |
| 22 | `20261129_video_studio_storage_limit.sql` | Not reflected by the current bucket setting: `videos.file_size_limit` is 200 MiB, not 5 GiB. The 5 GiB per-user aggregate quota is a separate live Storage trigger. The historical 5 GiB object-limit SQL was not replayed. |
| 23 | `20261202_video_studio_client_privileges.sql` | Live grants match the intent: anon cannot SELECT the Video Studio queue; authenticated can SELECT; service_role can manage queue rows. |
| 24 | `20261203_harden_non_chat_rls_policies.sql` | Owner policies are authenticated-only and use initplan-wrapped `auth.uid()`. A later anonymous-auth guard was found to be permissive rather than restrictive; the new migration below now embeds the anonymous check directly in each non-Chat owner policy. |

## Applied correction and verification

The live Security Advisor originally flagged anonymous-auth access on multiple non-Chat owner tables. A follow-up migration had created permissive guard policies; permissive policies are OR-combined, so that pattern did not reliably deny access when another owner policy matched.

The new migration changes the existing owner policies on these 10 non-Chat tables:
- `coin_transactions`
- `generation_history`
- `profiles`
- `project_files`
- `projects`
- `subscriptions`
- `user_roles`
- `video_studio_job_clips`
- `video_studio_jobs`
- `wallets`

Each owner predicate now requires `is_anonymous=false` (and fails closed if the claim is absent). Redundant permissive guard policies were removed. Owner scoping and normal signed-in access remain intact.

Rollback-only/read-only JWT simulation:
- Anonymous-authenticated JWT: wallet rows visible = 0.
- Permanent authenticated JWT: own wallet rows visible = 1.

## Current Security Advisor snapshot

After the correction, Security Advisor reports:
- Anonymous access warnings: 5 remaining — two `cron` extension tables, two Chat tables, and `storage.objects`. These were intentionally left unchanged because the request excludes Chat and its Storage policies; cron extension policies are not app-owned.
- Leaked Password Protection: 1 warning. This is a Supabase Auth plan/feature setting, not safely changeable through this SQL audit on the current Free setup.
- RLS enabled with no policies: 3 informational findings — `paddle_payment_events`, `rate_limit_counters`, and `vision_analysis_usage`. Live privilege checks show anon and authenticated have no SELECT grant on these tables; service_role has access. No public policy should be added merely to silence the informational lint.

## Storage quota distinction

- Per-user aggregate video quota: 5 GiB, enforced by the live `enforce_video_storage_user_quota` trigger on `storage.objects`.
- Current `videos` bucket per-object limit: 200 MiB.
- The Supabase project-level upload cap is separate and may be lower than the bucket setting.
- Do not confuse the 5 GiB account quota with the maximum size of a single uploaded MP4.

## Ledger reconciliation after this review

- Previous snapshot: 51 GitHub SQL files / 30 ledger rows.
- One new migration was applied and its matching SQL source committed.
- Expected current snapshot: 52 GitHub SQL files / 31 ledger rows; the 24 historical unmatched files remain intentionally un-replayed.
- The ledger row `revoke_anon_storage_object_privileges_v2` still has no matching source file in GitHub. Its exact SQL was not reconstructed or fabricated.

## Decision

The mismatch is now documented file by file. Historical SQL remains evidence, not a command to replay. Only the new, verified non-Chat policy correction was applied.
