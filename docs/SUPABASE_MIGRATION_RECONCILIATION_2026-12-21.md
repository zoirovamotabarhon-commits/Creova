# Supabase migration reconciliation — 2027-01-02

Repository: `zoirovamotabarhon-commits/Creova`, branch `main`
Supabase project: `krlvzkfevvgorhwaplcb`

## Migration inventory

- Migration files on this branch: **79**
- Every migration file has a unique **14-digit version**.
- Production migration ledger after repair: **79 applied versions**.
- Repository migration files: **79**.
- Exact version/name matches: **79/79**.
- Pending local migrations: **0**.

The original SQL for historical rows was recovered directly from the live `supabase_migrations.statements` column. The previous placeholder-only migration reconciliation is no longer used.

Three `video_studio_jobs` rows exist in production history. Their recorded SQL statements are identical and idempotent; all three exact versioned files are retained so a clean migration replay follows the recorded history.

## Bootstrap migration repair

The following early migration groups are now versioned uniquely and in chronological order:

- Initial schema: profiles, generation history, wallets, coin transactions, subscriptions, admin roles, coin operations, and production integrity.
- Generation charging, storage buckets, signup bonus/vision limits, and subscription feature limits.
- Chat foundation, voice messages, user images, chat files, WAV support, history integrity, and generation linkage.

The two legacy files that both used version `20260912` now have distinct versions, avoiding a duplicate-version collision.

The live schema was checked directly: all core tables, wallet/coin RPCs, generation charging, rate limiting, Chat tables and columns, and storage buckets exist. The optional `assistant_memories` table is absent and no application code references it, so its unused table, trigger, policies, grants, and comment were removed from the early Chat foundation migration. The migration now matches the actual product schema.

**Production migration-ledger repair completed:** the 20 verified bootstrap versions were recorded as already applied with `created_by = migration-repair-verified-20270102`; no old SQL was replayed over later production definitions. A final live comparison confirms 79 ledger rows (59 existing production entries plus 20 verified bootstrap history entries), 79 migration files, 79 exact version/name matches, zero missing files, and zero pending files. The repair was history-only; it did not execute or modify application tables.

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
- The storage quota trigger function's direct RPC execution was revoked from `anon` and `authenticated`; only `service_role` retains execute permission. The storage trigger remains attached.
- The seven chat RLS init-plan warnings were removed by the separate Chat RLS optimization migration.

## Separate remaining security setting

Supabase Auth's leaked-password protection is still disabled in project settings. This is not a migration-history discrepancy and must be enabled in the Supabase Auth dashboard. Remaining unused-index and service-only RLS advisor notices are informational and were not changed without evidence.
