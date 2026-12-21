# Supabase migration reconciliation — 2026-12-21

Repository: `zoirovamotabarhon-commits/Creova`, branch `main`
Supabase project: `krlvzkfevvgorhwaplcb`

## Inventory

- SQL migration files on `main`: **70**
- Migration history rows in the live database: **51**
- File/history entries whose normalized migration slugs match: **44**
- Files without a direct history-row match: **26**
- Live history rows without a direct file match: **5**

The 70-versus-51 count is not evidence that 19 migrations are unapplied. The repo contains bootstrap/legacy files, Chat-era files, later replacements, and renamed/combined migrations. Never replay all unmatched files as a batch.

## Content-level checks completed

The live database currently contains the expected non-Chat effects for these historical files, even where the migration history name/version does not match the filename:

- Bootstrap schema: `profiles`, `generation_history`, `wallets`, `coin_transactions`, `subscriptions`, `user_roles`, `projects`, and `project_files` exist.
- Coin/rate-limit layer: `change_wallet_balance`, `create_generation_with_charge`, `check_and_increment_rate_limit`, and `apply_coin_transactions_batch` exist. Coin mutation RPCs are executable by `service_role`, not `anon` or `authenticated`.
- Video Studio: job and clip tables, worker RPCs, service-role-only queue writes, and the 5 GiB per-user storage quota trigger exist.
- The current `create_video_studio_free_test_job` enforces a maximum of 120 seconds and zero coin charge; the database also enforces the project-wide temporary free-test cap.
- `claim_video_studio_clip` currently polls already-submitted provider interactions even after the submission retry cap. Its live definition matches the later poll-after-submit behavior.
- Content Studio: `content_items.user_id` has default `auth.uid()`; owner-scoped authenticated policies are present.
- Non-Chat owner policies are restricted to `authenticated` and include anonymous-session rejection.
- Video Studio job/clip tables grant authenticated users read access only; worker writes are service-role only.

## Files without direct history-row matches

### Legacy/bootstrap or superseded
`001_profiles.sql`, `002_generation_history.sql`, `003_wallets.sql`, `004_coin_transactions.sql`, `005_subscriptions.sql`, `006_admin_roles.sql`, `007_coin_operations.sql`, `008_production_integrity.sql`, `20260905_atomic_coin_transaction.sql`, `20260912_create_generation_with_charge.sql`, `20260912_create_storage_buckets.sql`, `20260923_signup_bonus_vision_and_limits.sql`, and `20260928_subscription_feature_limits.sql`.

Their principal non-Chat schema/functions are present or superseded by later live definitions. Do not replay these files over production.

### Chat-only; intentionally not modified
`20261006_ai_assistant_foundation.sql`, `20261008_chat_voice_messages.sql`, `20261013_chat_user_images.sql`, `20261014_chat_files.sql`, `20261015_chat_audio_wav.sql`, `20261016_chat_history_integrity.sql`, and `20261018_chat_messages_generation_id.sql`.

Per the project owner's instruction, Chat tables and Chat migrations were excluded from changes. The live `chat_conversations` and `chat_messages` tables and the `chat-files` bucket were observed. The old `assistant_memories` table from the earliest Chat foundation file is not present; it was not created because Chat is out of scope.

### Non-Chat historical files with effects present
- `20261129_restrict_internal_rpc_execution.sql`: service-role-only RPC grants verified.
- `20261129_video_studio_storage_limit.sql`: later Video Studio storage/quota configuration supersedes the original bucket-size setting; current per-user quota trigger is 5 GiB.
- `20261202_video_studio_client_privileges.sql`: authenticated SELECT-only access verified.
- `20261203_harden_non_chat_rls_policies.sql`: current non-Chat owner policies are authenticated-only and owner-scoped.
- `20261218192000_video_studio_poll_after_max_attempts.sql`: current live clip-claim function includes the polling behavior.
- `20261219_content_items_owner_default.sql`: current `user_id` default is `auth.uid()`.

## Live history rows without a direct current-file match

- `revoke_anon_storage_object_privileges_v2` — related to the checked-in storage-object revoke migrations; preserve the live history row.
- `free_video_two_per_day_no_coins` — its free/no-charge behavior is reflected in the live free-test RPC and later cap logic.
- `free_video_max_duration_two_minutes` — the live free-test RPC validates the 120-second maximum.
- `video_studio_poll_submitted_clips_after_submit_limit` — the live clip-claim RPC contains this polling behavior; the checked-in later poll migration is the source-level counterpart.
- `content_items_default_owner` — equivalent live default is represented by `20261219_content_items_owner_default.sql`.

## Safety and remaining source-control caveat

No unmatched historical SQL was blindly replayed. No Chat table or Chat policy was altered.

The live schema/effects for the important non-Chat features were checked directly. However, five historical DB migration records do not have one-to-one source filenames on `main`; the original SQL bodies cannot be recovered from the migration-history list alone. Keep these records intact and do not fabricate historical SQL or mark migrations repaired based only on filename counts. If exact historical reproducibility is required, recover those original SQL bodies from the original migration authoring source/backups and add them as archival records, not as newly executable migrations.
