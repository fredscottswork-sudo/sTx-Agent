-- Quota / privilege fixtures only. No auth user is created; transaction rolls back.
begin;
-- Clear only inside this rolled-back transaction to isolate today's global counter.
delete from public.private_signup_quotas;
set local role service_role;
select public.reserve_private_signup(repeat('a',64));
select public.reserve_private_signup(repeat('a',64));
select public.reserve_private_signup(repeat('a',64));
do $$begin
 begin perform public.reserve_private_signup(repeat('a',64));raise exception 'IP quota failed open';exception when raise_exception then if sqlerrm<>'Private signup limit' then raise;end if;end;
 begin perform public.reserve_private_signup('invalid');raise exception 'Fingerprint validation failed open';exception when raise_exception then if sqlerrm<>'Invalid fingerprint' then raise;end if;end;
 if has_function_privilege('anon','public.reserve_private_signup(text)','execute') or has_function_privilege('authenticated','public.reserve_private_signup(text)','execute') then raise exception 'Quota reservation exposed';end if;
end$$;
reset role;
insert into public.private_signup_quotas(day,fingerprint,attempts) values((now() at time zone 'UTC')::date,repeat('b',64),17);
set local role service_role;
do $$begin
 begin perform public.reserve_private_signup(repeat('c',64));raise exception 'Global quota failed open';exception when raise_exception then if sqlerrm<>'Private signup limit' then raise;end if;end;
end$$;
reset role;
rollback;
select 'PASS: private account IP/global quota, fingerprint validation, service-role-only reservation; no user created, fixtures rolled back' as result;
