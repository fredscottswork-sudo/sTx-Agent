-- Transactional integration fixture. Never acceptance data; always rolls back.
begin;
create temporary table test_context as select gen_random_uuid() as user_a,gen_random_uuid() as user_b,gen_random_uuid() as tenant_a,gen_random_uuid() as tenant_b,gen_random_uuid() as worker_a,gen_random_uuid() as worker_b;
insert into auth.users(id) select user_a from test_context union all select user_b from test_context;
insert into public.tenants(id,name) select tenant_a,'Transactional collector test A' from test_context union all select tenant_b,'Transactional collector test B' from test_context;
insert into public.tenant_members(tenant_id,user_id,role) select tenant_a,user_a,'owner' from test_context union all select tenant_b,user_b,'owner' from test_context;
grant select on test_context to authenticated,service_role;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select user_a::text from test_context),true);
do $$declare c uuid;op uuid;begin
 perform public.reserve_connection_request((select tenant_a from test_context));
 c:=public.connect_source((select tenant_a from test_context),'Transactional source','https://example.com','https://example.com/rounds','rest','unit-test-key-not-real');
 if (select count(*) from public.connections)<>1 then raise exception 'Own connection missing';end if;
 select operator_id into op from public.connections where id=c;
 begin perform public.queue_backtest(op,2,.01);raise exception 'Coverage gate failed open';exception when raise_exception then if sqlerrm not like 'Requires 30,000%' then raise;end if;end;
 begin perform public.connect_source((select tenant_b from test_context),'forbidden','https://example.com','https://example.com/rounds','rest',null);raise exception 'Isolation failed open';exception when raise_exception then if sqlerrm<>'Forbidden' then raise;end if;end;
 begin perform public.worker_connection_key(c);raise exception 'Vault access failed open';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub',(select user_b::text from test_context),true);
do $$begin if (select count(*) from public.connections)<>0 then raise exception 'Tenant isolation failed';end if;end$$;
reset role;
set local role service_role;
do $$declare c public.connections;b public.backtests;cfg jsonb;meta jsonb;begin
 select * into c from public.claim_connections((select worker_a from test_context),1);
 if c.id is null then raise exception 'Lease claim failed';end if;
 if (select count(*) from public.claim_connections((select worker_b from test_context),1))<>0 then raise exception 'Double claim';end if;
 if public.worker_connection_key(c.id)<>'unit-test-key-not-real' then raise exception 'Encryption roundtrip failed';end if;
 insert into public.round_observations(tenant_id,connection_id,round_no,crash,fairness) values(c.tenant_id,c.id,'unit-only',2,'missing-seeds');
 insert into public.round_observations(tenant_id,connection_id,round_no,crash,fairness) values(c.tenant_id,c.id,'unit-only',2,'missing-seeds') on conflict(connection_id,round_no) do nothing;
 if (select count(*) from public.round_observations where connection_id=c.id)<>1 then raise exception 'Dedupe failed';end if;
 begin update public.round_observations set crash=3 where connection_id=c.id;raise exception 'Append-only failed open';exception when raise_exception then if sqlerrm<>'Round and evidence records are append-only' then raise;end if;end;
 -- Insert only a control-plane job fixture, never fake verified rounds.
 insert into public.backtests(tenant_id,config,status,git_sha) values(c.tenant_id,jsonb_build_object('operator_id',c.operator_id),'queued','test-fixture');
 select * into b from public.claim_backtest((select worker_a from test_context));
 if b.id is null then raise exception 'Job claim failed';end if;
 if (select count(*) from public.claim_backtest((select worker_b from test_context)))<>0 then raise exception 'Job double claim';end if;
 cfg:=b.config||jsonb_build_object('artifact_path',b.tenant_id::text||'/backtests/'||b.id::text||'.json');
 begin perform public.finish_backtest(b.id,(select worker_b from test_context),repeat('a',40),cfg,'{"results":[]}',null);raise exception 'Lease gate failed open';exception when raise_exception then if sqlerrm<>'Job lease lost' then raise;end if;end;
 meta:=jsonb_build_object('name','ridge-logistic','artifact_path',b.tenant_id::text||'/models/'||b.id::text||'.json','evaluation',jsonb_build_object('enabled',true,'verified_rounds',25000,'oos_rounds',5000,'candidate_brier',.1,'baseline_brier',.2));
 begin perform public.finish_backtest(b.id,(select worker_a from test_context),repeat('a',40),cfg,'{"results":[]}',meta);raise exception 'Evidence gate failed open';exception when raise_exception then if sqlerrm<>'Model evidence gate failed' then raise;end if;end;
 perform public.finish_backtest(b.id,(select worker_a from test_context),repeat('a',40),cfg,'{"results":[]}',null);
 if (select status from public.backtests where id=b.id)<>'completed' then raise exception 'Atomic completion failed';end if;
end$$;
reset role;
rollback;
select 'PASS: isolation, vault, coverage gate, exclusive leases, dedupe, append-only observations, stale-job rejection and atomic publication; all fixtures rolled back' as result;
