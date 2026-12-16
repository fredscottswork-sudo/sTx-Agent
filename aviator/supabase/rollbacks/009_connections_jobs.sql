begin;
drop function if exists public.claim_backtest(uuid),public.queue_backtest(uuid,numeric,numeric),public.worker_connection_key(uuid),public.claim_connections(uuid,integer),public.pause_connection(uuid,boolean),public.connect_source(uuid,text,text,text,text,text),public.reserve_connection_request(uuid);
drop index if exists public.backtest_one_active_operator;
alter table public.models drop column if exists operator_id,drop column if exists evaluation;
alter table public.backtests drop column if exists lease_owner,drop column if exists lease_until,drop column if exists error_code;
drop table if exists public.connection_requests,public.round_observations,public.connection_keys,public.connections;
commit;
