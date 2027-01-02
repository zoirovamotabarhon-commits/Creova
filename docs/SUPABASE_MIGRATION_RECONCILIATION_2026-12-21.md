# Supabase migration reconciliation — 2027-01-02

Repository: `zoirovamotabarhon-commits/Creova`, branch `main`
Supabase project: `krlvzkfevvgorhwaplcb`

## Migration inventory

- Migration files on this branch: **78**
- Every migration file has a unique **14-digit version**.
- Production migration ledger before the final baseline repair: **58 applied versions**.
- Exact source files recovered for production: **58/58 applied versions**.
- Twenty early bootstrap migrations have been assigned unique 14-digit versions and retained for clean installs. Their live effects were verified before planning the production ledger repair.

The original SQL for historical rows was recovered directly from the live `supabase_migrations.statements` column. The previous placeholder-only migration reconciliation is no longer used.

Three `video_studio_jobs` rows exist in production history. Their recorded SQL statements are identical and idempotent; all three exact versioned files are retained so a clean migration replay follows the recorded history.

## Bootstrap migration repair

The following early migration groups are now versioned uniquely and in chronological order:

- Initial schema: profiles, generation history, wallets, coin transactions, subscriptions, admin roles, coin operations, and production integrity.
- Generation charging, storage buckets, signup bonus/vision limits, and subscription feature limits.
- Chat foundation, voice messages, user images, chat files, WAV support, history integrity, and generation linkage.

The two legacy files that both used version `20260912` now have distinct versions, avoiding a duplicate-version collision.

The live schema was checked directly: all core tables, wallet/coin RPCs, generation charging, rate limiting, Chat tables and columns, and storage buckets exist. The optional `assistant_memories` table is absent and no application code references it, so its unused table, trigger, policies, grants, and comment were removed from the early Chat foundation migration. The migration now matches the actual product schema.

**Production migration-ledger repair is the final step:** after this branch is merged, the 20 verified bootstrap versions will be recorded as already applied, without replaying older SQL over later production definitions. Do not run `supabase db push` against production before that repair is completed.

## Important corrections made

- Restored exact SQL for seven historical migrations that had previously been represented by placeholders.
- Replaced the untracked broad historical music-refund script with the exact production migration. The production migration is limited to the single previously approved generation; the broad refund loop is not retained.
- Restored the missing policy-drop statement in the recorded non-Chat RLS migration.
- Renamed legacy migration files to exact production versions using the SQL recorded by Supabase.
- Removed six unrecorded local files whose effects were already present in production.
- Removed an unrecorded Video Studio migration that would have raised the **per-object** video limit to 5 GiB. The live videos bucket limit is **200 MiB per object**; this is separate from the **5 GiB aggregate per-user quota**.
- The live 5 GiB aggregate quota now covers `videos`, `chat-files`, and `generation-assets`. Current bucket-level object limits are 200 MiB, 500 MiB, and 50 MiB respectively; Supabase plan limits can impose a lower effective upload limit.

## Live checks

- Core tables, wallet/coin RPCs, generation charging, rate limiting, Chat tables, project tables, and storage buckets were checked directly.
- Signup wallet credit logic and subscription-plan checks are present in the live functions.
- Coin mutation and internal worker RPCs are service-role-only.
- Non-Chat owner policies are authenticated-only and reject anonymous sessions.
- Video Studio queue tables grant authenticated users read access only; worker writes remain service-role-only.
- `claim_video_studio_clip` polls submitted provider interactions after the submission retry cap; its live definition and service-role grants were verified.
- `content_items.user_id` has default `auth.uid()`.
- The 5 GiB global storage trigger was tested transactionally: an upload over the aggregate quota was rejected and a small upload was accepted; the test transaction was rolled back.
- The seven chat RLS init-plan warnings were removed by the separate Chat RLS optimization migration.

## Separate remaining security setting

Supabase Auth's leaked-password protection is still disabled in project settings. This is not a migration-history discrepancy and must be enabled in the Supabase Auth dashboard. Remaining unused-index and service-only RLS advisor notices are informational and were not changed without evidence.
