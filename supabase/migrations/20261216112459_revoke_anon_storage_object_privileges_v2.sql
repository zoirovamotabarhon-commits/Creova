-- Restore the applied historical migration version.
-- The operation is idempotent and matches the repository's later private-bucket
-- hardening: anonymous clients cannot access storage object metadata.
REVOKE ALL PRIVILEGES ON TABLE storage.objects FROM anon;
