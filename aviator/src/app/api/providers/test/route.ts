import {sameOrigin} from '@/lib/server/origin';
import {createClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {serverDb} from '@/lib/supabase/server';
import {providerSchema,providerTestRequest} from '@/lib/server/providers';
export async function POST(req:Request){
 // Never allow cross-origin credentialed writes / credential probes.
 if(!sameOrigin(req))return Response.json({error:'Invalid origin'},{status:403});
 const db=await serverDb();if(!db)return Response.json({error:'Database not configured'},{status:503});
 const {data:{user}}=await db.auth.getUser();if(!user)return Response.json({error:'Authentication required'},{status:401});
 const body=z.object({provider_id:z.string().uuid()}).safeParse(await req.json().catch(()=>null));if(!body.success)return Response.json({error:'Invalid request'},{status:400});
 const {data,error}=await db.from('providers').select('id,tenant_id,kind,base_url,model').eq('id',body.data.provider_id).single();
 const parsed=providerSchema.safeParse(data);if(error||!parsed.success)return Response.json({error:'Provider not found'},{status:404});
 const {error:quota}=await db.rpc('reserve_connection_request',{t:parsed.data.tenant_id});if(quota)return Response.json({error:'Provider check limit reached. Retry later.'},{status:429});
 const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!serviceKey||!url)return Response.json({error:'Provider test worker not configured'},{status:503});
 const worker=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:secret,error:keyError}=await worker.rpc('worker_provider_key',{t:parsed.data.tenant_id,p:parsed.data.id});
 if(keyError||typeof secret!=='string')return Response.json({error:'No encrypted key available'},{status:409});
 try{
 const request=providerTestRequest(parsed.data,secret);const response=await fetch(request.url,{headers:request.headers,signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});
 await response.body?.cancel();
 await worker.from('audit_log').insert({tenant_id:parsed.data.tenant_id,event:'PROVIDER_KEY_TEST',details:{provider_id:parsed.data.id,status:response.status}});
 return Response.json(response.ok?{ok:true}:{error:`Provider returned HTTP ${response.status}`},{status:response.ok?200:502,headers:{'cache-control':'no-store'}});
 }catch{return Response.json({error:'Provider connection failed or endpoint not allowlisted'},{status:502})}
}
