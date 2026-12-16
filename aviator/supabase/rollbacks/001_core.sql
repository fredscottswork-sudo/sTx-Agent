begin;
drop policy if exists tenant_storage_read on storage.objects;
drop function if exists public.ingest_round(uuid,text,numeric,text,text,text[],timestamptz,text);
drop function if exists public.bootstrap_tenant(text);
drop table if exists public.feature_flags,public.audit_log,public.backtests,public.agent_runs,public.api_keys,public.providers,public.models,public.bets,public.sessions,public.forecasts,public.round_seeds,public.rounds,public.operators cascade;
drop function if exists public.immutable_round();
drop function if exists public.is_member(uuid);
drop table if exists public.tenant_members,public.tenants;
commit;
