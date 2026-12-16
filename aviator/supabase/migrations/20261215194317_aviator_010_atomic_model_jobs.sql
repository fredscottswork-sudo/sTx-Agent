begin;
-- No stale/replaced worker may publish an enabled model after losing its lease.
create function public.finish_backtest(job uuid,worker uuid,revision text,configuration jsonb,report jsonb,model_metadata jsonb default null) returns void language plpgsql security definer set search_path='' as $$
declare b public.backtests;op uuid;ev jsonb;begin
 select * into strict b from public.backtests where id=job for update;
 if b.status<>'running' or b.lease_owner is distinct from worker or b.lease_until is null or b.lease_until<now() then raise exception 'Job lease lost';end if;
 if revision is null or revision!~'^[a-f0-9]{40}$' or jsonb_typeof(report->'results') is distinct from 'array' then raise exception 'Invalid report';end if;
 op:=(b.config->>'operator_id')::uuid;
 if configuration->>'operator_id' is distinct from op::text or configuration->>'artifact_path' is distinct from (b.tenant_id::text||'/backtests/'||job::text||'.json') then raise exception 'Report provenance mismatch';end if;
 if model_metadata is not null then
 ev:=model_metadata->'evaluation';
 if model_metadata->>'artifact_path' is distinct from (b.tenant_id::text||'/models/'||job::text||'.json') or coalesce(model_metadata->>'name','') not in ('ridge-logistic','boosted-stumps') then raise exception 'Model provenance mismatch';end if;
 if (ev->>'enabled')::boolean and not coalesce(((ev->>'improvement_lower_95')::numeric>.001 and (ev->>'verified_rounds')::integer>=25000 and (ev->>'oos_rounds')::integer>=5000 and (ev->>'candidate_brier')::numeric<(ev->>'baseline_brier')::numeric),false) then raise exception 'Model evidence gate failed';end if;
 update public.models set enabled=false where tenant_id=b.tenant_id and operator_id=op and enabled;
 insert into public.models(tenant_id,operator_id,name,enabled,verified_rounds,oos_rounds,brier,baseline_brier,artifact_path,git_sha,evaluation)
 values(b.tenant_id,op,model_metadata->>'name',(ev->>'enabled')::boolean,(ev->>'verified_rounds')::integer,(ev->>'oos_rounds')::integer,(ev->>'candidate_brier')::numeric,(ev->>'baseline_brier')::numeric,model_metadata->>'artifact_path',revision,ev);
 end if;
 update public.backtests set status='completed',git_sha=revision,config=configuration,results=report->'results',lease_owner=null,lease_until=null,error_code=null where id=job;
 insert into public.audit_log(tenant_id,event,details) values(b.tenant_id,'BACKTEST_COMPLETED',jsonb_build_object('backtest_id',job,'operator_id',op,'git_sha',revision));
end$$;
revoke all on function public.finish_backtest(uuid,uuid,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.finish_backtest(uuid,uuid,text,jsonb,jsonb,jsonb) to service_role;
commit;
