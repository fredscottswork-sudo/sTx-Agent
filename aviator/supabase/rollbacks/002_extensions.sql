begin;
alter table public.bets drop constraint bets_tenant_id_session_id_fkey;
alter table public.sessions drop constraint sessions_tenant_id_id_key;
-- Shared extensions intentionally retained on rollback.
commit;
