begin;
create function public.ingest_round_checked(op uuid,num text,claimed numeric,commitment text,server_seed text,clients text[],ts timestamptz,v text,wasm_value numeric,wasm_commitment text) returns uuid language plpgsql security definer set search_path='' as $$
declare h text;expected numeric;actual_commitment text;begin
 if v not in ('spribe','studio') or wasm_value is null or wasm_commitment is null then raise exception 'WASM verification required';end if;
 h:=encode(extensions.digest(convert_to(case when v='spribe' then server_seed||array_to_string(clients,'') else array_to_string(clients,'')||server_seed end,'UTF8'),'sha512'),'hex');
 actual_commitment:=encode(extensions.digest(convert_to(server_seed,'UTF8'),'sha256'),'hex');
 expected:=greatest(1,trunc((case when v='spribe' then 97 else 96 end)*4503599627370496::numeric/(4503599627370496-('x'||substr(h,1,13))::bit(52)::bigint))/100);
 if expected<>wasm_value or actual_commitment<>wasm_commitment then raise exception 'WASM_SQL_DISAGREEMENT';end if;
 return public.ingest_round(op,num,claimed,commitment,server_seed,clients,ts,v);
end$$;
revoke all on function public.ingest_round_checked(uuid,text,numeric,text,text,text[],timestamptz,text,numeric,text) from public,anon,authenticated;
grant execute on function public.ingest_round_checked(uuid,text,numeric,text,text,text[],timestamptz,text,numeric,text) to service_role;
commit;
