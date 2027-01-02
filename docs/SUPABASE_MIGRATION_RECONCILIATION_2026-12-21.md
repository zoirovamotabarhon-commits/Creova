# Supabase migration reconciliation — 2027-01-02

Repository: `zoirovamotabarhon-commits/Creova`, branch `main`
Supabase project: `krlvzkfevvgorhwaplcb`

## Exact production migration history

- SQL migration files on the reconciliation branch: **78**
- Live `supabase_migrations.schema_migrations` rows: **58**
- Applied production versions with an exact matching `version_name.sql` file: **58/58**
- Applied production versions without a matching exact-version file: **0**

The original SQL for historical rows was recovered from the live `schema_migrations.statements` column. This replaces the earlier placeholder-only reconciliation.

Three `video_studio_jobs` rows exist in production history. Their recorded SQL statements are identical and idempotent; all three exact versioned files are retained so a clean migration replay follows the recorded history.

## Important corrections made

- Restored the exact SQL for seven historical migrations that had previously been represented by placeholders.
- Replaced the untracked broad historical music-refund script with the exact production migration. The production migration is limited to the single previously approved generation; the broad refund loop is not retained.
- Restored the missing policy-drop statement in the recorded non-Chat RLS migration.
- Removed six unrecorded local files whose effects were already present in the live schema.
- Removed an unrecorded Video Studio migration that would have raised the **per-object** video limit to 5 GiB. The live videos bucket limit is **200 MiB per object**; this is separate from the **5 GiB aggregate per-user quota**.
- The live 5 GiB aggregate quota now covers `videos`, `chat-files`, and `generation-assets`. Current bucket-level object limits are 200 MiB, 500 MiB, and 50 MiB respectively; Supabase plan limits can impose a lower effective upload limit.

## Twenty early bootstrap/legacy files retained

The following 20 early files remain in the repository but do not have corresponding rows in the current production migration ledger:

- `001_profiles.sql` through `008_production_integrity.sql`
- `20260905_atomic_coin_transaction.sql`
- `20260912_create_generation_with_charge.sql`
- `20260912_create_storage_buckets.sql`
- `20260923_signup_bonus_vision_and_limits.sql`
- `20260928_subscription_feature_limits.sql`
- `20261006_ai_assistant_foundation.sql`
- `20261008_chat_voice_messages.sql`
- `20261013_chat_user_images.sql`
- `20261014_chat_files.sql`
- `20261015_chat_audio_wav.sql`
- `20261016_chat_history_integrity.sql`
- `20261018_chat_messages_generation_id.sql`

They are retained as the early bootstrap source for a clean installation. They were not blindly replayed or marked as applied: the live database has the core tables/functions and Chat columns, but the optional `assistant_memories` table from the earliest Chat foundation migration is absent and no application code references it. The live database already has the later Chat tables and storage features.

**Do not run `supabase db push` against production until these 20 bootstrap files have a separately reviewed baseline/repair strategy.** The 58 applied production versions are now exact, but the early bootstrap set is intentionally left as a separate reconciliation item rather than risking older definitions overwriting later production behavior.

## Live checks

- Core tables, wallet/coin RPCs, generation charging, rate limiting, Chat tables, project tables, and storage buckets were checked directly.
- Coin mutation and internal worker RPCs are service-role-only.
- Non-Chat owner policies are authenticated-only and reject anonymous sessions.
- Video Studio queue tables grant authenticated users read access only; worker writes remain service-role-only.
- `claim_video_studio_clip` polls submitted provider interactions after the submission retry cap; its live definition and service-role grants were verified.
- `content_items.user_id` has default `auth.uid()`.
- The 5 GiB global storage trigger was tested transactionally: an upload over the aggregate quota was rejected and a small upload was accepted; the test transaction was rolled back.

## Separate remaining security setting

Supabase Auth's leaked-password protection is still disabled in project settings. This is not a migration-history discrepancy and must be enabled in the Supabase Auth dashboard. The remaining unused-index and service-only RLS advisor notices are informational and were not changed without evidence.
