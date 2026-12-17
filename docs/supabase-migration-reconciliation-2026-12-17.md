# Supabase migration reconciliation — 2026-12-17

## Snapshot

- GitHub `main`: 51 SQL files under `supabase/migrations/`.
- Supabase migration ledger: 30 recorded rows.
- Matching by normalized migration name (removing a leading date prefix): 27 GitHub files match ledger names.
- 24 GitHub SQL files have no matching migration-ledger name.
- One ledger row has no matching SQL file: `revoke_anon_storage_object_privileges_v2`.

The count difference is not proof that the 23 unmatched SQL files were never executed. Several may have been applied manually in SQL Editor or belong to an earlier bootstrap process. Likewise, a ledger row without a matching file does not establish its exact SQL contents.

## Files not represented by a matching ledger name

```text
001_profiles.sql
002_generation_history.sql
003_wallets.sql
004_coin_transactions.sql
005_subscriptions.sql
006_admin_roles.sql
007_coin_operations.sql
008_production_integrity.sql
20260905_atomic_coin_transaction.sql
20260912_create_generation_with_charge.sql
20260912_create_storage_buckets.sql
20260923_signup_bonus_vision_and_limits.sql
20260928_subscription_feature_limits.sql
20261006_ai_assistant_foundation.sql
20261008_chat_voice_messages.sql
20261013_chat_user_images.sql
20261014_chat_files.sql
20261015_chat_audio_wav.sql
20261016_chat_history_integrity.sql
20261018_chat_messages_generation_id.sql
20261129_restrict_internal_rpc_execution.sql
20261129_video_studio_storage_limit.sql
20261202_video_studio_client_privileges.sql
20261203_harden_non_chat_rls_policies.sql
```

## Ledger row without a matching file

- `revoke_anon_storage_object_privileges_v2` (ledger version `20261216112459`).

Its exact SQL was not recovered from the repository, so no replacement migration file was fabricated.

## Safety decision

- Do not bulk-run or replay unmatched SQL files.
- Do not re-run historical Chat migrations; Chat tables, policies, and data are intentionally outside this audit's change scope.
- Before marking any unmatched non-Chat file as applied, compare its DDL/data effects with the live catalog and migration history.
- The 2026-12-16 non-Chat RLS hardening is recorded in the ledger and has a matching GitHub migration file.
- The current 5 GiB per-user video quota migration and queue/worker migrations remain separate, already-recorded changes; this report does not alter them.

This report records the observed mismatch without claiming that an untracked migration is either applied or unapplied.
