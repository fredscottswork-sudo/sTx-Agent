begin;
create function public.start_agent_run(t uuid,r text,m text,tc integer,dc numeric) returns uuid language plpgsql security definer set search_path='' as $$declare rid uuid;begin
 perform pg_advisory_xact_lock(hashtextextended(t::text,1));
 -- A crashed server's lock expires after maxDuration plus one minute.
 update public.agent_runs set status='interrupted' where tenant_id=t and status='running' and created_at<now()-interval '3 minutes';
 if exists(select 1 from public.agent_runs where tenant_id=t and status='running') then raise exception 'Run already active';end if;
 insert into public.agent_runs(tenant_id,role,mode,status,token_cap,dollar_cap) values(t,r,m,'running',tc,dc) returning id into rid;
 return rid;
end$$;
revoke all on function public.start_agent_run(uuid,text,text,integer,numeric) from public,anon,authenticated;
grant execute on function public.start_agent_run(uuid,text,text,integer,numeric) to service_role;
commit;
