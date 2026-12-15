-- Control-plane constraint fixtures only. All rows are rolled back.
begin;
do $$declare t uuid:=gen_random_uuid();a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();r uuid:=gen_random_uuid();n uuid;h text:=encode(extensions.digest('abc','sha512'),'hex');c text:=encode(extensions.digest('a','sha256'),'hex');v numeric;begin
 insert into public.tenants(id,name) values(t,'Transactional metadata fixture');
 insert into public.operators(id,tenant_id,name,variant) values(a,t,'Fixture A','spribe'),(b,t,'Fixture B','spribe');
 v:=greatest(1,trunc(97*4503599627370496::numeric/(4503599627370496-('x'||substr(h,1,13))::bit(52)::bigint))/100);
 insert into public.rounds(id,tenant_id,operator_id,round_no,crash_verified,crash_claimed,hash_sha512,hash_sha256_commitment,round_ts,verified,mismatch) values(r,t,a,'fixture-base',v,v,h,c,now(),true,false);
 if exists(select 1 from public.rounds where id=r and (determinism_tier is not null or known_before_takeoff is not null)) then raise exception 'Unknown evidence was classified';end if;
 insert into public.rounds(tenant_id,operator_id,round_no,crash_verified,crash_claimed,hash_sha512,hash_sha256_commitment,round_ts,verified,mismatch,chain_of) values(t,a,'fixture-child',v,v,h,c,now(),true,false,r);
 begin
 insert into public.rounds(tenant_id,operator_id,round_no,crash_verified,crash_claimed,hash_sha512,hash_sha256_commitment,round_ts,verified,mismatch,chain_of) values(t,b,'cross-operator',v,v,h,c,now(),true,false,r);
 raise exception 'Cross-operator chain accepted';exception when foreign_key_violation then null;end;
 begin
 insert into public.rounds(tenant_id,operator_id,round_no,crash_claimed,hash_sha256_commitment,round_ts,verified,mismatch,determinism_tier) values(t,a,'unverified-d',v,c,now(),false,true,'D1');
 raise exception 'Unverified D metadata accepted';exception when check_violation then null;end;
 begin
 insert into public.rounds(tenant_id,operator_id,round_no,crash_verified,crash_claimed,hash_sha512,hash_sha256_commitment,round_ts,verified,mismatch,seed_pre_revealed,known_before_takeoff) values(t,a,'contradictory',v,v,h,c,now(),true,false,true,false);
 raise exception 'Contradictory early reveal accepted';exception when check_violation then null;end;
 begin update public.rounds set determinism_tier='D1' where id=r;raise exception 'Append-only failed open';exception when raise_exception then if sqlerrm<>'Round and evidence records are append-only' then raise;end if;end;
end$$;
rollback;
select 'PASS: unknown defaults, same-operator chains, verified-only D metadata, reveal consistency and append-only preservation; fixtures rolled back' as result;
