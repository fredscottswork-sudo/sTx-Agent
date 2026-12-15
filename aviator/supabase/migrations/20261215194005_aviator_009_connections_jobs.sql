begin;
-- Operational telemetry is separate from the append-only verified round ledger.
create table public.connections (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id),
 operator_id uuid not null unique, site_url text not null, endpoint text not null,
 transport text not null check(transport in ('rest','websocket','browser')),
 enabled boolean not null default true,
 status text not null default 'waiting-worker' check(status in ('waiting-worker','connecting','live','retrying','blocked','paused')),
 detail text not null default 'Waiting for an available collector worker.',
 last_seen_at timestamptz, last_round_no text, observed_count bigint not null default 0,
 verified_count bigint not null default 0, failure_count integer not null default 0,
 lease_owner uuid, lease_until timestamptz, next_attempt_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 foreign key(tenant_id,operator_id) references public.operators(tenant_id,id), unique(tenant_id,id)
);
create table public.connection_keys (
 connection_id uuid primary key,tenant_id uuid not null,ciphertext bytea not null,
 nonce bytea not null,key_id uuid not null,masked text not null,
 foreign key(tenant_id,connection_id) references public.connections(tenant_id,id)
);
create table public.round_observations (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, connection_id uuid not null,
 round_no text not null check(length(round_no) between 1 and 100), crash numeric not null check(crash>=1 and crash<=4.4e15),
 round_ts timestamptz, received_at timestamptz not null default now(),
 fairness text not null check(fairness in ('complete','missing-seeds')),
 foreign key(tenant_id,connection_id) references public.connections(tenant_id,id), unique(connection_id,round_no)
);
create index observation_recent on public.round_observations(tenant_id,received_at desc);
create index connection_claim on public.connections(next_attempt_at,lease_until) where enabled;
create trigger observations_immutable before update or delete on public.round_observations for each row execute function public.immutable_round();
create table public.connection_requests(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),created_at timestamptz not null default now());
create index connection_request_recent on public.connection_requests(tenant_id,created_at);
do $$declare t text;begin
 foreach t in array array['connections','connection_keys','round_observations','connection_requests'] loop
 execute format('alter table public.%I enable row level security',t);
 if t in ('connections','round_observations') then execute format('create policy tenant_read on public.%I for select to authenticated using(public.is_member(tenant_id))',t);end if;
 end loop;
end$$;
revoke all on public.connection_keys,public.connection_requests from anon,authenticated;
create function public.reserve_connection_request(t uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.is_member(t) then raise exception 'Forbidden';end if;
 perform pg_advisory_xact_lock(hashtextextended(t::text,909));
 if (select count(*) from public.connection_requests where tenant_id=t and created_at>now()-interval '1 hour')>=30 then raise exception 'Connection inspection limit reached. Try again later.';end if;
 delete from public.connection_requests where tenant_id=t and created_at<now()-interval '1 day';
 insert into public.connection_requests(tenant_id) values(t);
end$$;
create function public.connect_source(t uuid, display_name text, site text, target text, kind text, secret text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare op uuid;c uuid;k uuid;n bytea;begin
 if not public.is_member(t) then raise exception 'Forbidden';end if;
 perform pg_advisory_xact_lock(hashtextextended(t::text,910));
 if kind not in ('rest','websocket','browser') or length(target)>2048 or length(site)>2048 or target!~'^(https|wss)://' or site!~'^https://' then raise exception 'Invalid connection';end if;
 if (select count(*) from public.connections where tenant_id=t)>=10 then raise exception 'Workspace connection limit reached';end if;
 if kind='browser' and secret is not null then raise exception 'Use a direct API endpoint for key-based authentication';end if;
 insert into public.operators(tenant_id,name,adapter,variant,endpoint,enabled,config)
 values(t,left(display_name,100),case when kind='browser' then 'dom' else kind end,'auto',target,true,'{"collector":"managed"}') returning id into op;
 insert into public.connections(tenant_id,operator_id,site_url,endpoint,transport) values(t,op,site,target,kind) returning id into c;
 if secret is not null then
 if length(secret)<8 or length(secret)>8192 then raise exception 'Invalid key length';end if;
 select id into k from pgsodium.create_key();n:=pgsodium.crypto_aead_det_noncegen();
 insert into public.connection_keys(connection_id,tenant_id,ciphertext,nonce,key_id,masked)
 values(c,t,pgsodium.crypto_aead_det_encrypt(convert_to(secret,'UTF8'),convert_to(t::text||c::text,'UTF8'),k,n),n,k,'••••'||right(secret,4));
 end if;
 insert into public.feature_flags(tenant_id,name,value) values(t,'selected_operator',to_jsonb(op::text)) on conflict(tenant_id,name) do update set value=excluded.value;
 insert into public.audit_log(tenant_id,event,details) values(t,'CONNECTION_CREATED',jsonb_build_object('connection_id',c,'transport',kind));
 return c;
end$$;
create function public.pause_connection(c uuid,paused boolean) returns void language plpgsql security definer set search_path='' as $$declare t uuid;op uuid;begin
 select tenant_id,operator_id into strict t,op from public.connections where id=c;
 if not public.is_member(t) then raise exception 'Forbidden';end if;
 update public.connections set enabled=not paused,status=case when paused then 'paused' else 'waiting-worker' end,detail=case when paused then 'Paused by workspace member.' else 'Waiting for an available collector worker.' end,lease_until=null,lease_owner=null,next_attempt_at=now() where id=c;
 update public.operators set enabled=not paused where id=op;
end$$;
create function public.claim_connections(worker uuid,capacity integer default 1) returns setof public.connections language plpgsql security definer set search_path='' as $$begin
 return query with selected as (
 select c.id from public.connections c join public.operators o on o.id=c.operator_id where c.enabled and o.enabled and c.next_attempt_at<=now() and (c.lease_until is null or c.lease_until<now()) order by c.next_attempt_at for update of c skip locked limit least(greatest(capacity,0),4)
 ) update public.connections c set lease_owner=worker,lease_until=now()+interval '45 seconds',status='connecting',detail='Collector connecting.' from selected s where c.id=s.id returning c.*;
end$$;
create function public.worker_connection_key(c uuid) returns text language sql stable security definer set search_path='' as $$
 select convert_from(pgsodium.crypto_aead_det_decrypt(ciphertext,convert_to(tenant_id::text||connection_id::text,'UTF8'),key_id,nonce),'UTF8') from public.connection_keys where connection_id=c
$$;
alter table public.models add column operator_id uuid,add column evaluation jsonb;
alter table public.models add foreign key(tenant_id,operator_id) references public.operators(tenant_id,id);
-- Queue jobs from the UI. Only trusted workers may claim/complete them.
alter table public.backtests add column lease_owner uuid,add column lease_until timestamptz,add column error_code text;
create unique index backtest_one_active_operator on public.backtests(tenant_id,(config->>'operator_id')) where status in ('queued','running');
create function public.queue_backtest(op uuid,target numeric default 2,fraction numeric default .01) returns uuid language plpgsql security definer set search_path='' as $$declare t uuid;n bigint;r uuid;v text;begin
 select tenant_id,variant into strict t,v from public.operators where id=op;
 if not public.is_member(t) then raise exception 'Forbidden';end if;
 if target<1.05 or target>100 or fraction<=0 or fraction>.05 then raise exception 'Invalid staking settings';end if;
 perform pg_advisory_xact_lock(hashtextextended(op::text,911));
 select id into r from public.backtests where tenant_id=t and config->>'operator_id'=op::text and status in ('queued','running') limit 1;
 if r is not null then return r;end if;
 if (select count(*) from public.backtests where tenant_id=t and created_at>now()-interval '1 hour')>=3 then raise exception 'Backtest queue limit reached. Try again later.';end if;
 select count(*) into n from public.rounds where operator_id=op and verified;
 if n<30000 or v not in ('spribe','studio') then raise exception 'Requires 30,000 verified rounds for one calibrated operator (% available).',n;end if;
 insert into public.backtests(tenant_id,config,status,git_sha) values(t,jsonb_build_object('operator_id',op,'variant',v,'target',target,'fraction',fraction,'cutoff',now(),'advanced',true),'queued','pending-worker') returning id into r;
 return r;
end$$;
create function public.claim_backtest(worker uuid) returns setof public.backtests language plpgsql security definer set search_path='' as $$begin
 return query with selected as (select id from public.backtests where status='queued' or (status='running' and lease_until<now()) order by created_at for update skip locked limit 1)
 update public.backtests b set status='running',lease_owner=worker,lease_until=now()+interval '2 minutes',error_code=null from selected s where b.id=s.id returning b.*;
end$$;
revoke all on function public.reserve_connection_request(uuid),public.connect_source(uuid,text,text,text,text,text),public.pause_connection(uuid,boolean),public.queue_backtest(uuid,numeric,numeric),public.claim_connections(uuid,integer),public.worker_connection_key(uuid),public.claim_backtest(uuid) from public,anon,authenticated;
grant execute on function public.reserve_connection_request(uuid),public.connect_source(uuid,text,text,text,text,text),public.pause_connection(uuid,boolean),public.queue_backtest(uuid,numeric,numeric) to authenticated;
grant execute on function public.claim_connections(uuid,integer),public.worker_connection_key(uuid),public.claim_backtest(uuid) to service_role;
alter publication supabase_realtime add table public.connections,public.round_observations;
commit;
