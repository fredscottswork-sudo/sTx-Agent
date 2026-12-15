begin;
create index sessions_active_expiry on public.sessions(expires_at,operator_id) where active;
select cron.schedule('aviator-live-ingest','2 seconds',$job$
 select net.http_post(
  url:=(select decrypted_secret from vault.decrypted_secrets where name='aviator_ingest_url'),
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='aviator_ingest_secret')),
  body:='{}'::jsonb,timeout_milliseconds:=15000)
 where exists(select 1 from public.sessions s join public.operators o on o.id=s.operator_id and o.tenant_id=s.tenant_id where s.active and s.expires_at>now() and o.enabled);
$job$);
commit;
