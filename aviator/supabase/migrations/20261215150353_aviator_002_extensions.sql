begin;
create extension if not exists pgsodium;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
alter table public.sessions add unique(tenant_id,id);
alter table public.bets add foreign key(tenant_id,session_id) references public.sessions(tenant_id,id);
commit;
