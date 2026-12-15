begin;
create extension if not exists pgcrypto with schema extensions;
create table public.tenants(id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
create table public.tenant_members(tenant_id uuid references public.tenants(id) on delete cascade, user_id uuid references auth.users(id) on delete cascade, role text not null check(role in ('owner','member')), primary key(tenant_id,user_id));
create function public.is_member(t uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.tenant_members where tenant_id=t and user_id=auth.uid())$$;
create table public.operators(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id), name text not null,
 variant text not null default 'auto' check(variant in ('auto','spribe','studio')), adapter text not null default 'rest' check(adapter in ('rest','websocket','dom')),
 endpoint text, fairness_url text, enabled boolean not null default false, config jsonb not null default '{}', created_at timestamptz not null default now(), unique(tenant_id,id));
create table public.rounds(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id), operator_id uuid not null,
 round_no text not null, crash_verified numeric(20,2), crash_claimed numeric(20,2) not null check(crash_claimed>=1), hash_sha512 text check(hash_sha512 ~ '^[a-f0-9]{128}$'),
 hash_sha256_commitment text not null check(hash_sha256_commitment ~ '^[a-f0-9]{64}$'), ingest_ts timestamptz not null default now(), round_ts timestamptz not null,
 gap_ms bigint, tier_used smallint not null default 0 check(tier_used between 0 and 4), verified boolean not null, mismatch boolean not null,
 foreign key(tenant_id,operator_id) references public.operators(tenant_id,id),unique(operator_id,round_no),unique(tenant_id,id),
 check(verified<>mismatch),check((verified and crash_verified is not null) or (not verified and crash_verified is null)));
-- numeric(20,2) intentionally accommodates the formula's 4.36e15 maximum;
-- numeric(10,2) would overflow valid 52-bit tail values.
create index rounds_tenant_time on public.rounds(tenant_id,round_ts desc);
create table public.round_seeds(id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id), round_id uuid not null, server_seed text not null, client_seeds text[] not null check(cardinality(client_seeds)=3), revealed_at timestamptz, commitment_published_at timestamptz, foreign key(tenant_id,round_id) references public.rounds(tenant_id,id),unique(round_id));
create table public.forecasts(id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id), round_id uuid, contract jsonb not null, created_at timestamptz not null default now(), foreign key(tenant_id,round_id) references public.rounds(tenant_id,id));
create table public.sessions(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),operator_id uuid,active boolean not null default false,expires_at timestamptz not null default now()+interval '1 hour',balance numeric not null default 1000 check(balance>=0),settings jsonb not null default '{}',created_at timestamptz not null default now(),foreign key(tenant_id,operator_id) references public.operators(tenant_id,id));
create table public.bets(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),round_id uuid not null,session_id uuid not null references public.sessions(id),stake numeric not null check(stake>0),cashout numeric not null check(cashout>=1),pnl numeric,created_at timestamptz not null default now(),foreign key(tenant_id,round_id) references public.rounds(tenant_id,id));
create table public.models(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),name text not null,enabled boolean not null default false,verified_rounds integer not null default 0,oos_rounds integer not null default 0,brier numeric,baseline_brier numeric,artifact_path text,git_sha text not null,created_at timestamptz not null default now(),check(not enabled or (verified_rounds>=25000 and oos_rounds>=5000 and brier<baseline_brier and brier is not null and baseline_brier is not null)));
create table public.providers(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),name text not null,kind text not null check(kind in ('openai','anthropic','google','deepseek','mistral','groq','openrouter','compatible')),base_url text,model text not null,enabled boolean not null default true,created_at timestamptz not null default now(),unique(tenant_id,id));
create table public.api_keys(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),provider_id uuid not null,ciphertext bytea not null,nonce bytea not null,key_id uuid not null,masked text not null,created_at timestamptz not null default now(),foreign key(tenant_id,provider_id) references public.providers(tenant_id,id),unique(provider_id));
create table public.agent_runs(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),role text not null check(role in ('SCOUT','ARCHITECT','BUILDER','AUDITOR','CALIBRATOR','JUDGE')),mode text not null check(mode in ('single','cascade','ensemble','debate')),status text not null default 'queued',token_cap integer not null check(token_cap>0),dollar_cap numeric not null check(dollar_cap>0),tokens_used integer not null default 0,dollars_used numeric not null default 0,transcript jsonb not null default '[]',created_at timestamptz not null default now());
create table public.backtests(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),config jsonb not null,status text not null default 'queued',results jsonb,git_sha text not null,created_at timestamptz not null default now());
create table public.audit_log(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),event text not null,details jsonb not null default '{}',created_at timestamptz not null default now());
create table public.feature_flags(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),name text not null,value jsonb not null default '{}',unique(tenant_id,name));
-- RLS on every table; membership helper does not expose other tenants.
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
create policy tenant_read on public.tenants for select to authenticated using(public.is_member(id));
create policy membership_read on public.tenant_members for select to authenticated using(public.is_member(tenant_id));
do $$declare t text;begin
 foreach t in array array['operators','rounds','round_seeds','forecasts','bets','sessions','models','providers','api_keys','agent_runs','backtests','audit_log','feature_flags'] loop
 execute format('alter table public.%I enable row level security',t);
 if t<>'api_keys' then execute format('create policy tenant_read on public.%I for select to authenticated using(public.is_member(tenant_id))',t);end if;
 end loop;
 foreach t in array array['operators','sessions','providers','feature_flags'] loop
 execute format('create policy tenant_write on public.%I for insert to authenticated with check(public.is_member(tenant_id))',t);
 execute format('create policy tenant_edit on public.%I for update to authenticated using(public.is_member(tenant_id)) with check(public.is_member(tenant_id))',t);
 end loop;
end$$;
revoke all on public.api_keys from anon,authenticated;
-- Onboarding is the sole tenant creation path. A caller cannot join another tenant.
create function public.bootstrap_tenant(tenant_name text) returns uuid language plpgsql security definer set search_path='' as $$declare t uuid;begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 select tenant_id into t from public.tenant_members where user_id=auth.uid() limit 1;
 if t is not null then return t;end if;
 insert into public.tenants(name) values(left(tenant_name,100)) returning id into t;
 insert into public.tenant_members values(t,auth.uid(),'owner');
 return t;
end$$;
revoke all on function public.bootstrap_tenant(text) from public;
grant execute on function public.bootstrap_tenant(text) to authenticated;
create function public.immutable_round() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Round and evidence records are append-only';end$$;
create trigger rounds_immutable before update or delete on public.rounds for each row execute function public.immutable_round();
create trigger seeds_immutable before update or delete on public.round_seeds for each row execute function public.immutable_round();
create trigger audit_immutable before update or delete on public.audit_log for each row execute function public.immutable_round();
-- Compute in the database as the final trust boundary, independent of adapter claims.
create function public.ingest_round(op uuid,num text,claimed numeric,commitment text,server_seed text,clients text[],ts timestamptz,v text) returns uuid language plpgsql security definer set search_path='' as $$
declare t uuid;rid uuid;h text;c text;prefix bigint;result numeric;ok boolean;begin
 if v not in ('spribe','studio') or cardinality(clients)<>3 or server_seed is null or array_position(clients,null) is not null or claimed<1 then raise exception 'Invalid round';end if;
 select tenant_id into strict t from public.operators where id=op and enabled;
 h:=encode(extensions.digest(convert_to(case when v='spribe' then server_seed||array_to_string(clients,'') else array_to_string(clients,'')||server_seed end,'UTF8'),'sha512'),'hex');
 c:=encode(extensions.digest(convert_to(server_seed,'UTF8'),'sha256'),'hex');
 prefix:=('x'||substr(h,1,13))::bit(52)::bigint;
 result:=greatest(1,trunc((case when v='spribe' then 97 else 96 end)*4503599627370496::numeric/(4503599627370496-prefix))/100);
 ok:=c=lower(commitment) and result=claimed;
 insert into public.rounds(tenant_id,operator_id,round_no,crash_verified,crash_claimed,hash_sha512,hash_sha256_commitment,round_ts,verified,mismatch)
 values(t,op,num,case when ok then result else null end,claimed,h,lower(commitment),ts,ok,not ok) on conflict(operator_id,round_no) do nothing returning id into rid;
 if rid is not null then
 insert into public.round_seeds(tenant_id,round_id,server_seed,client_seeds) values(t,rid,server_seed,clients);
 if not ok then insert into public.audit_log(tenant_id,event,details) values(t,'VERIFIER_MISMATCH',jsonb_build_object('round_id',rid,'computed',result,'claimed',claimed));end if;
 end if;
 return rid;
end$$;
revoke all on function public.ingest_round(uuid,text,numeric,text,text,text[],timestamptz,text) from public,anon,authenticated;
grant execute on function public.ingest_round(uuid,text,numeric,text,text,text[],timestamptz,text) to service_role;
alter publication supabase_realtime add table public.rounds,public.agent_runs,public.backtests;
insert into storage.buckets(id,name,public) values('model-artifacts','model-artifacts',false) on conflict do nothing;
create policy tenant_storage_read on storage.objects for select to authenticated using(bucket_id='model-artifacts' and public.is_member((storage.foldername(name))[1]::uuid));
commit;
