begin;
create type public.determinism_tier as enum ('D1','D2','D3','D4','D5','D6','D7','D8','S');
create type public.leak_source as enum ('pre_round_seed','hash_chain','seed_reuse','round_object','websocket_timing','generator_diagnostic','explicit_dataset_overlap','signal_timing');
-- NULL means unknown, not statistical-only and not a negative finding.
alter table public.rounds
 add column determinism_tier public.determinism_tier,
 add column leak_source public.leak_source,
 add column known_before_takeoff boolean,
 add column seed_pre_revealed boolean,
 add column chain_of uuid,
 add column latency_delta_ms integer,
 add constraint rounds_operator_identity unique(tenant_id,operator_id,id),
 add constraint rounds_chain_same_operator foreign key(tenant_id,operator_id,chain_of) references public.rounds(tenant_id,operator_id,id),
 add constraint rounds_chain_not_self check(chain_of is null or chain_of<>id),
 add constraint rounds_d_requires_verification check(determinism_tier is null or determinism_tier='S' or verified),
 add constraint rounds_pre_reveal_consistent check(seed_pre_revealed is not true or known_before_takeoff is true);
-- Existing append-only triggers / RLS / service-role-only ingestion remain unchanged.
-- No historical row is upgraded, no S backfill, no client claim-promotion RPC.
commit;
