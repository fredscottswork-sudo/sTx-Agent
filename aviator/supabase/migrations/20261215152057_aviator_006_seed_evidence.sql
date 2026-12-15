begin;
create table public.seed_observations(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),operator_id uuid not null,server_seed text not null,commitment text not null,source text not null default 'user_wasm',observed_at timestamptz not null default now(),foreign key(tenant_id,operator_id) references public.operators(tenant_id,id),unique(operator_id,commitment,source));
alter table public.seed_observations enable row level security;
create policy tenant_read on public.seed_observations for select to authenticated using(public.is_member(tenant_id));
create trigger seed_observations_immutable before update or delete on public.seed_observations for each row execute function public.immutable_round();
create function public.record_seed_recovery(op uuid,seed text,commitment text) returns void language plpgsql security definer set search_path='' as $$declare t uuid;begin
 select tenant_id into strict t from public.operators where id=op;
 if not public.is_member(t) then raise exception 'Forbidden';end if;
 if length(seed)>4096 or encode(extensions.digest(convert_to(seed,'UTF8'),'sha256'),'hex')<>commitment then raise exception 'Commitment mismatch';end if;
 insert into public.seed_observations(tenant_id,operator_id,server_seed,commitment) values(t,op,seed,commitment) on conflict do nothing;
 -- User-supplied evidence never proves trusted pre-round availability.
 insert into public.audit_log(tenant_id,event,details) values(t,'SEED_RECOVERED',jsonb_build_object('operator_id',op,'commitment',commitment,'provenance','user_wasm'));
end$$;
revoke all on function public.record_seed_recovery(uuid,text,text) from public,anon,authenticated;
grant execute on function public.record_seed_recovery(uuid,text,text) to authenticated;
commit;
