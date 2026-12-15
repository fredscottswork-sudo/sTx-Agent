begin;
create function public.put_provider_key(p uuid, secret text) returns void language plpgsql security definer set search_path='' as $$
declare t uuid;k uuid;n bytea;begin
 select tenant_id into strict t from public.providers where id=p;
 if not public.is_member(t) then raise exception 'Forbidden';end if;
 if length(secret)<8 or length(secret)>8192 then raise exception 'Invalid key length';end if;
 select id into k from pgsodium.create_key();n:=pgsodium.crypto_aead_det_noncegen();
 insert into public.api_keys(tenant_id,provider_id,ciphertext,nonce,key_id,masked)
 values(t,p,pgsodium.crypto_aead_det_encrypt(convert_to(secret,'UTF8'),convert_to(t::text||p::text,'UTF8'),k,n),n,k,'••••'||right(secret,4))
 on conflict(provider_id) do update set ciphertext=excluded.ciphertext,nonce=excluded.nonce,key_id=excluded.key_id,masked=excluded.masked,created_at=now();
 insert into public.audit_log(tenant_id,event,details) values(t,'PROVIDER_KEY_ROTATED',jsonb_build_object('provider_id',p));
end$$;
create function public.provider_key_masks() returns table(provider_id uuid,masked text,created_at timestamptz) language sql stable security definer set search_path='' as $$select provider_id,masked,created_at from public.api_keys where public.is_member(tenant_id)$$;
create function public.worker_provider_key(t uuid,p uuid) returns text language sql stable security definer set search_path='' as $$select convert_from(pgsodium.crypto_aead_det_decrypt(ciphertext,convert_to(tenant_id::text||provider_id::text,'UTF8'),key_id,nonce),'UTF8') from public.api_keys where tenant_id=t and provider_id=p$$;
revoke all on function public.put_provider_key(uuid,text),public.provider_key_masks(),public.worker_provider_key(uuid,uuid) from public,anon,authenticated;
grant execute on function public.put_provider_key(uuid,text),public.provider_key_masks() to authenticated;
grant execute on function public.worker_provider_key(uuid,uuid) to service_role;
commit;
