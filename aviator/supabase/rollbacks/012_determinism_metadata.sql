begin;
alter table public.rounds drop constraint rounds_chain_same_operator,drop constraint rounds_operator_identity,drop constraint rounds_chain_not_self,drop constraint rounds_d_requires_verification,drop constraint rounds_pre_reveal_consistent,
 drop column determinism_tier,drop column leak_source,drop column known_before_takeoff,drop column seed_pre_revealed,drop column chain_of,drop column latency_delta_ms;
drop type public.leak_source;
drop type public.determinism_tier;
commit;
