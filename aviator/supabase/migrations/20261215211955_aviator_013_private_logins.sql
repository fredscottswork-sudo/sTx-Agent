begin;
create table public.private_signup_quotas(day date not null,fingerprint text not null,attempts integer not null check(attempts>0),primary key(day,fingerprint));
alter table public.private_signup_quotas enable row level security;
revoke all on public.private_signup_quotas from public,anon,authenticated;
create function public.reserve_private_signup(fingerprint text) returns void language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; used integer;begin
 if fingerprint is null or fingerprint !~ '^[a-f0-9]{64}$' then raise exception 'Invalid fingerprint';end if;
 perform pg_advisory_xact_lock(9873418201);
 delete from public.private_signup_quotas q where q.day<today-7;
 select coalesce(sum(q.attempts),0) into used from public.private_signup_quotas q where q.day=today;
 if used>=20 then raise exception 'Private signup limit';end if;
 select q.attempts into used from public.private_signup_quotas q where q.day=today and q.fingerprint=reserve_private_signup.fingerprint;
 if coalesce(used,0)>=3 then raise exception 'Private signup limit';end if;
 insert into public.private_signup_quotas(day,fingerprint,attempts) values(today,fingerprint,1) on conflict on constraint private_signup_quotas_pkey do update set attempts=private_signup_quotas.attempts+1;
end$$;
revoke all on function public.reserve_private_signup(text) from public,anon,authenticated;
grant execute on function public.reserve_private_signup(text) to service_role;
commit;
