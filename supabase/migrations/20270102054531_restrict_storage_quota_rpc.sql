revoke all on function public.enforce_user_storage_quota() from public;
revoke all on function public.enforce_user_storage_quota() from anon;
revoke all on function public.enforce_user_storage_quota() from authenticated;
grant execute on function public.enforce_user_storage_quota() to service_role;
