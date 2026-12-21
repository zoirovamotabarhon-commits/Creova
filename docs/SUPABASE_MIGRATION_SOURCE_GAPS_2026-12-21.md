# Historical Supabase migration source gaps — 2026-12-21

Repository: `zoirovamotabarhon-commits/Creova`, branch `main`
Supabase project: `krlvzkfevvgorhwaplcb`

## Verified database history

The live Supabase migration ledger was queried directly on 2026-12-21. These five rows have no one-to-one original SQL file in the current repository tree:

| Ledger version | Ledger name | Source status on main | Current-state evidence / nearest checked-in source |
|---|---|---|---|
| `20261216112459` | `revoke_anon_storage_object_privileges_v2` | Original body not found. Related, but not identical by provenance, to `20261216_revoke_anon_storage_object_privileges.sql` and `20261216_revoke_anon_storage_objects_private_buckets.sql`. | The live database privilege state was inspected in the migration reconciliation. Do not claim either checked-in file is the exact v2 body. |
| `20261217120214` | `free_video_two_per_day_no_coins` | Original body not found. No exact matching source filename. | Later free-test implementations exist in `20261218_video_studio_free_test_atomic_limit.sql` and `20261218_video_studio_free_test_global_cap.sql`; these implement a temporary project-wide three-attempt/30-day test allowance, not proof of the earlier two-per-day SQL body. |
| `20261217120223` | `free_video_max_duration_two_minutes` | Original body not found. | Current two-minute guard is represented by `20261217_video_studio_free_duration_guard.sql`, and the live free-test RPC also rejects durations over 120 seconds. This is current-behavior evidence, not recovery of the original body. |
| `20261218190919` | `video_studio_poll_submitted_clips_after_submit_limit` | Original body not found under the ledger name. | The later checked-in `20261218192000_video_studio_poll_after_max_attempts.sql` contains the live polling-after-submit-cap behavior. It is the closest source counterpart; exact byte-for-byte identity to the missing body is unproven. |
| `20261219152913` | `content_items_default_owner` | No file with the ledger name; the SQL body is represented by `20261219_content_items_owner_default.sql`. | The checked-in file contains `alter table public.content_items alter column user_id set default auth.uid();`, matching the verified live default. |

## Recovery conclusion

- The current `main` migration directory and the repository's branch-name inventory were inspected. GitHub code search did not locate the exact missing bodies on `main`; the connector could not enumerate migration-directory contents for slash-named branches, so those branch trees remain unverified. The exact five bodies were not recovered from the accessible checked-in source.
- The live migration ledger stores each migration's version and name, not the original SQL text. The ledger alone cannot reconstruct the SQL body.
- The four later/related source files above document current or superseding behavior. They must not be relabelled as the exact historical originals without the original authoring artifact or a verified backup.
- No synthetic SQL has been placed under the missing historical version numbers. No migration history row was edited or deleted.
- No production DDL was executed as part of this source-recovery task. Chat tables, Chat policies, and Chat storage policies were not changed.

## Safe completion policy

Treat these five rows as **historical source gaps**, not unapplied migrations. Preserve the live database and its migration ledger. For reproducible fresh installs, use the maintained ordered migration set plus a separately reviewed baseline/snapshot strategy; do not replay reconstructed historical scripts against production.

Exact historical recovery can only be closed if one of the following is obtained: an original Git object/commit or tag, a developer workstation/archive, a CI artifact containing the source tree, or a verified backup of the original migration files. If none exists, the gap is irrecoverable as an exact historical artifact and must remain explicitly documented rather than fabricated.
