import {z} from 'zod';
import {boundedText} from '@/lib/server/body';
import {sameOrigin} from '@/lib/server/origin';
import {serverDb} from '@/lib/supabase/server';
import {publicFetch} from '@/lib/connections/network';
import {selectFreeOpenRouterModel} from '@/lib/server/openrouter-setup';
export const runtime='nodejs';export const maxDuration=30;
export async function POST(req:Request){
 if(!sameOrigin(req))return Response.json({error:'Invalid origin'},{status:403});
 const db=await serverDb();if(!db)return Response.json({error:'Account service unavailable'},{status:503});
 const {data:{user}}=await db.auth.getUser();if(!user)return Response.json({error:'Sign in first'},{status:401});
 let text:string;try{text=await boundedText(req,10000)}catch{return Response.json({error:'Request too large'},{status:413})}
 let body:unknown;try{body=JSON.parse(text||'null')}catch{return Response.json({error:'Invalid request'},{status:400})}
 const input=z.object({tenant:z.string().uuid(),key:z.string().min(8).max(8192)}).safeParse(body);
 if(!input.success)return Response.json({error:'Enter a valid key'},{status:400});
 const {error:quota}=await db.rpc('reserve_connection_request',{t:input.data.tenant});if(quota)return Response.json({error:'Setup request limit reached or workspace unavailable.'},{status:429});
 try{
  const headers={authorization:`Bearer ${input.data.key}`};
  const probe=await publicFetch('https://openrouter.ai/api/v1/auth/key',{headers,maxBytes:65536,timeout:8000,redirects:0});
  if(probe.status!==200)return Response.json({error:'OpenRouter did not accept this key. Check it and retry.'},{status:400});
  const catalog=await publicFetch('https://openrouter.ai/api/v1/models',{maxBytes:4*1024*1024,timeout:10000,redirects:0});if(catalog.status!==200)throw new Error('CATALOG_UNAVAILABLE');
  const model=selectFreeOpenRouterModel(JSON.parse(catalog.text()));
  const {error}=await db.rpc('setup_openrouter',{t:input.data.tenant,selected_model:model,secret:input.data.key});if(error)throw new Error('VAULT_UNAVAILABLE');
  return Response.json({ok:true,model,detail:'Key checked and encrypted. A free model is selected. No paid completion was requested.'},{headers:{'cache-control':'no-store'}});
 }catch{return Response.json({error:'Could not complete OpenRouter setup. Check your key or retry shortly; no paid model was invoked.'},{status:502})}
}
