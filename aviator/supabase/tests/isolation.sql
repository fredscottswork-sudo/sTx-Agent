-- Transactional integration test: all users, tenants, seeds, keys, and rounds roll back.
begin;
do $$declare u uuid:=gen_random_uuid();v uuid:=gen_random_uuid();a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();p uuid:=gen_random_uuid();o uuid:=gen_random_uuid();begin
 insert into auth.users(id) values(u),(v);
 insert into public.tenants(id,name) values(a,'TEST A'),(b,'TEST B');
 insert into public.tenant_members values(a,u,'owner'),(b,v,'owner');
 insert into public.providers(id,tenant_id,name,kind,model) values(p,a,'TEST','openai','TEST');
 insert into public.operators(id,tenant_id,name,enabled,variant) values(o,a,'TEST',true,'spribe');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 perform set_config('aviator.test_operator',o::text,true);
 perform set_config('aviator.test_provider',p::text,true);
end$$;
set local role authenticated;
do $$begin
 if (select count(*) from public.tenants)<>1 then raise exception 'TENANT_ISOLATION_FAILED';end if;
 if (select count(*) from public.providers)<>1 then raise exception 'PROVIDER_ISOLATION_FAILED';end if;
 if has_table_privilege('authenticated','public.api_keys','select') then raise exception 'KEY_READ_EXPOSED';end if;
 if has_function_privilege('authenticated','public.worker_provider_key(uuid,uuid)','execute') then raise exception 'DECRYPT_EXPOSED';end if;
 perform public.put_provider_key(current_setting('aviator.test_provider')::uuid,'TEST_ONLY_NOT_A_REAL_KEY');
 if not exists(select 1 from public.provider_key_masks() where masked='••••_KEY') then raise exception 'MASK_FAILED';end if;
end$$;
set local role service_role;
do $$declare h text;result numeric;rid uuid;again uuid;begin
 h:=encode(extensions.digest('abc','sha512'),'hex');
 result:=greatest(1,trunc(97*4503599627370496::numeric/(4503599627370496-('x'||substr(h,1,13))::bit(52)::bigint))/100);
 rid:=public.ingest_round(current_setting('aviator.test_operator')::uuid,'TEST1',result,encode(extensions.digest('a','sha256'),'hex'),'a',array['b','c',''],now(),'spribe');
 if not exists(select 1 from public.rounds where id=rid and verified and not mismatch and crash_verified=result) then raise exception 'VERIFICATION_FAILED';end if;
 again:=public.ingest_round(current_setting('aviator.test_operator')::uuid,'TEST1',result,encode(extensions.digest('a','sha256'),'hex'),'a',array['b','c',''],now(),'spribe');
 if again is not null then raise exception 'DEDUPE_FAILED';end if;
 begin
 update public.rounds set crash_verified=2 where id=rid;
 raise exception 'IMMUTABILITY_FAILED';
 exception when raise_exception then if sqlerrm='IMMUTABILITY_FAILED' then raise;end if;
 end;
 rid:=public.ingest_round(current_setting('aviator.test_operator')::uuid,'TEST2',result+1,encode(extensions.digest('a','sha256'),'hex'),'a',array['b','c',''],now(),'spribe');
 if not exists(select 1 from public.rounds where id=rid and mismatch and not verified and crash_verified is null) then raise exception 'QUARANTINE_FAILED';end if;
 if not exists(select 1 from public.audit_log where details->>'round_id'=rid::text and event='VERIFIER_MISMATCH') then raise exception 'ALERT_FAILED';end if;
 if public.worker_provider_key((select tenant_id from public.providers where id=current_setting('aviator.test_provider')::uuid),current_setting('aviator.test_provider')::uuid)<>'TEST_ONLY_NOT_A_REAL_KEY' then raise exception 'DECRYPT_FAILED';end if;
end$$;
rollback;
