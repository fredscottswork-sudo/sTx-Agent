begin;
-- Atomic tenant-bound provider + vault setup; no shared accounts or default keys.
create function public.setup_openrouter(t uuid,selected_model text,secret text) returns uuid language plpgsql security definer set search_path='' as $$
declare p uuid;begin
 if not public.is_member(t) then raise exception 'Forbidden';end if;
 if selected_model is null or length(selected_model)>200 or not (selected_model='openrouter/free' or right(selected_model,5)=':free') then raise exception 'Quick setup requires a free model';end if;
 if secret is null or length(secret)<8 or length(secret)>8192 then raise exception 'Invalid key';end if;
 perform pg_advisory_xact_lock(hashtextextended(t::text,912));
 select id into p from public.providers where tenant_id=t and kind='openrouter' and name='Quick setup · OpenRouter' order by created_at limit 1;
 if p is null then
 insert into public.providers(tenant_id,name,kind,model,enabled) values(t,'Quick setup · OpenRouter','openrouter',selected_model,true) returning id into p;
 else update public.providers set model=selected_model,enabled=true where id=p;end if;
 perform public.put_provider_key(p,secret);
 insert into public.feature_flags(tenant_id,name,value) values(t,'setup_ai_provider',to_jsonb(p::text)) on conflict(tenant_id,name) do update set value=excluded.value;
 return p;
end$$;
revoke all on function public.setup_openrouter(uuid,text,text) from public,anon,authenticated;
grant execute on function public.setup_openrouter(uuid,text,text) to authenticated;
commit;
