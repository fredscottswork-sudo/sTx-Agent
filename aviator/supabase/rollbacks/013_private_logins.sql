begin;
drop function if exists public.reserve_private_signup(text);
drop table if exists public.private_signup_quotas;
-- Auth accounts are NOT deleted by a schema rollback.
commit;
