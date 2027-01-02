-- Remove direct table privileges from anonymous clients on non-chat user data.
-- Authenticated ownership-scoped RLS policies remain unchanged.
-- Chat tables and Storage objects are intentionally excluded.
REVOKE ALL PRIVILEGES ON TABLE
  public.coin_transactions,
  public.generation_history,
  public.profiles,
  public.project_files,
  public.projects,
  public.subscriptions,
  public.user_roles,
  public.wallets
FROM anon;

-- Keep signed-in app access governed by the existing authenticated RLS policies.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.project_files,
  public.projects
TO authenticated;
GRANT SELECT ON TABLE
  public.coin_transactions,
  public.generation_history,
  public.subscriptions,
  public.user_roles,
  public.wallets
TO authenticated;
