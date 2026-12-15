-- Synthetic control-plane fixtures only. No email, provider request or retained key.
begin;
create temporary table quick_context as select gen_random_uuid() as user_a,gen_random_uuid() as user_b;
insert into auth.users(id) select user_a from quick_context union all select user_b from quick_context;
grant select on quick_context to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select user_a::text from quick_context),true);
do $$declare t uuid;p uuid;p2 uuid;begin
 t:=public.bootstrap_tenant('Transactional quick setup');
 if public.bootstrap_tenant('Duplicate')<>t then raise exception 'Workspace not idempotent';end if;
 p:=public.setup_openrouter(t,'openrouter/free','TEST_ONLY_KEY_ONE');
 p2:=public.setup_openrouter(t,'fixture/model:free','TEST_ONLY_KEY_TWO');
 if p<>p2 then raise exception 'Provider duplicated';end if;
 if (select model from public.providers where id=p)<>'fixture/model:free' then raise exception 'Model not saved';end if;
 if not exists(select 1 from public.provider_key_masks() where provider_id=p and masked='••••_TWO') then raise exception 'Masked key missing';end if;
 if (select value from public.feature_flags where tenant_id=t and name='setup_ai_provider')<>to_jsonb(p::text) then raise exception 'Setup provider flag missing';end if;
 begin perform public.setup_openrouter(t,'paid/model','TEST_ONLY_KEY_ONE');raise exception 'Paid gate failed open';exception when raise_exception then if sqlerrm<>'Quick setup requires a free model' then raise;end if;end;
 perform set_config('quick.tenant',t::text,true);
 perform set_config('quick.provider',p::text,true);
end$$;
select set_config('request.jwt.claim.sub',(select user_b::text from quick_context),true);
do $$begin
 begin perform public.setup_openrouter(current_setting('quick.tenant')::uuid,'openrouter/free','TEST_ONLY_NOT_REAL');raise exception 'Cross-tenant write failed open';exception when raise_exception then if sqlerrm<>'Forbidden' then raise;end if;end;
 if exists(select 1 from public.providers where id=current_setting('quick.provider')::uuid) then raise exception 'Cross-tenant read failed open';end if;
 if has_function_privilege('anon','public.setup_openrouter(uuid,text,text)','execute') then raise exception 'Anonymous setup exposed';end if;
 if has_function_privilege('authenticated','public.worker_provider_key(uuid,uuid)','execute') then raise exception 'Decrypt exposed';end if;
end$$;
reset role;
set local role service_role;
do $$begin
 if public.worker_provider_key(current_setting('quick.tenant')::uuid,current_setting('quick.provider')::uuid)<>'TEST_ONLY_KEY_TWO' then raise exception 'Encrypted key roundtrip failed';end if;
end$$;
reset role;
rollback;
select 'PASS: automatic workspace, provider upsert, encrypted rotation, free-only gate, tenant isolation; fixtures rolled back' as result;
