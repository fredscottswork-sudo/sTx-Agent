import {sameOrigin} from '@/lib/server/origin';
import {createClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {serverDb} from '@/lib/supabase/server';
import {providerSchema} from '@/lib/server/providers';
import {completeProvider} from '@/lib/server/completion';
import {Budget,orchestrate,type Candidate} from '@/lib/domain/orchestration';
export const maxDuration=120;
const roles=z.enum(['SCOUT','ARCHITECT','BUILDER','AUDITOR','CALIBRATOR','JUDGE']);
const routing=z.record(z.string(),z.object({provider:z.string().uuid(),mode:z.enum(['single','cascade','ensemble','debate'])}));
const pricingSchema=z.record(z.string(),z.object({inputRate:z.number().positive(),outputRate:z.number().positive()}));
export async function POST(req:Request){
 if(!sameOrigin(req))return Response.json({error:'Invalid origin'},{status:403});
 const body=z.object({role:roles,prompt:z.string().min(1).max(12000)}).safeParse(await req.json().catch(()=>null));if(!body.success)return Response.json({error:'Invalid request'},{status:400});
 const db=await serverDb();if(!db)return Response.json({error:'Database not configured'},{status:503});
 const {data:{user}}=await db.auth.getUser();if(!user)return Response.json({error:'Authentication required'},{status:401});
 const {data:member}=await db.from('tenant_members').select('tenant_id').eq('user_id',user.id).limit(1).single();
 if(!member)return Response.json({error:'Workspace required'},{status:409});
 const tenant=String(member.tenant_id),url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return Response.json({error:'Agent worker not configured'},{status:503});
 const {data:flags,error:flagError}=await db.from('feature_flags').select('name,value').eq('tenant_id',tenant).in('name',['agents','agent_caps','agent_pricing']);
 if(flagError)return Response.json({error:'Configuration unavailable'},{status:503});
 const config=Object.fromEntries((flags??[]).map(f=>[String(f.name),f.value as unknown]));
 const assignments=routing.safeParse(config.agents),caps=z.object({tokens:z.number().int().min(256).max(100000),dollars:z.number().positive().max(100)}).safeParse(config.agent_caps),prices=pricingSchema.safeParse(config.agent_pricing);
 if(!assignments.success||!caps.success||!prices.success)return Response.json({error:'Save routing, caps, and per-model pricing first'},{status:409});
 const assignment=assignments.data[body.data.role];if(!assignment)return Response.json({error:'Role is unassigned'},{status:409});
 const {data:rows,error:providerError}=await db.from('providers').select('id,tenant_id,kind,base_url,model').eq('tenant_id',tenant).eq('enabled',true).order('created_at').limit(8);
 const providers=z.array(providerSchema).safeParse(rows);if(providerError||!providers.success)return Response.json({error:'Providers unavailable'},{status:503});
 const primary=providers.data.find(p=>p.id===assignment.provider);if(!primary)return Response.json({error:'Primary provider unavailable'},{status:409});
 const ordered=[primary,...providers.data.filter(p=>p.id!==primary.id)];
 const candidate=(id:string):Candidate|undefined=>prices.data[id]?{id,...prices.data[id]}:undefined;
 const candidates=ordered.map(p=>candidate(p.id)).filter((p):p is Candidate=>!!p);
 if(candidates[0]?.id!==primary.id)return Response.json({error:'Primary model pricing is required'},{status:409});
 const judge=assignments.data.JUDGE?candidate(assignments.data.JUDGE.provider):undefined;
 if(assignment.mode==='debate'&&(candidates.length<2||!judge))return Response.json({error:'Debate requires two priced providers and JUDGE assignment'},{status:409});
 const worker=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 // Atomic tenant lock prevents concurrent runs bypassing caps or double dispatch.
 const {data:runId,error:startError}=await worker.rpc('start_agent_run',{t:tenant,r:body.data.role,m:assignment.mode,tc:caps.data.tokens,dc:caps.data.dollars});
 if(startError||typeof runId!=='string')return Response.json({error:'An agent run is active or the run lock is unavailable'},{status:409});
 let progress=Promise.resolve();
 try{
  const result=await orchestrate({mode:assignment.mode,candidates,judge,prompt:`Role: ${body.data.role}\n${body.data.prompt}`,budget:new Budget(caps.data.tokens,caps.data.dollars),onProgress:(transcript,tokens,dollars)=>{progress=progress.then(async()=>{const {error}=await worker.from('agent_runs').update({transcript,tokens_used:tokens,dollars_used:dollars}).eq('id',runId).eq('tenant_id',tenant);if(error)throw new Error('Transcript persistence failed')});return progress},complete:async(c,prompt,maxOutput)=>{
   const provider=providers.data.find(p=>p.id===c.id);if(!provider)throw new Error('Provider unavailable');
   const {data:secret,error}=await worker.rpc('worker_provider_key',{t:tenant,p:c.id});if(error||typeof secret!=='string')throw new Error('Encrypted provider key unavailable');
   return completeProvider(provider,secret,prompt,maxOutput);
  }});
  const {error:saveError}=await worker.from('agent_runs').update({status:result.status,tokens_used:result.tokensReserved,dollars_used:result.dollarsReserved,transcript:result.transcript}).eq('id',runId).eq('tenant_id',tenant);
  if(saveError)throw new Error('Transcript persistence failed');
  console.log(JSON.stringify({event:'agent_run',run_id:runId,status:result.status,tokens_reserved:result.tokensReserved}));
  return Response.json({run_id:runId,status:result.status,result:result.result,reason:result.status==='blocked'?'No valid answer within configured limits':undefined});
 }catch{
  await worker.from('agent_runs').update({status:'failed'}).eq('id',runId).eq('tenant_id',tenant);
  return Response.json({error:'Agent run failed; inspect the persisted transcript'},{status:502});
 }
}
