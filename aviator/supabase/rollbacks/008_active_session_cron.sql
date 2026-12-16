begin;
drop index public.sessions_active_expiry;
select cron.schedule('aviator-live-ingest','2 seconds',$job$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='aviator_ingest_url'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='aviator_ingest_secret')),body:='{}'::jsonb,timeout_milliseconds:=1800);
$job$);
commit;
