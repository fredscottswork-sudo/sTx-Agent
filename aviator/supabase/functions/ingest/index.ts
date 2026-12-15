import { createClient } from 'npm:@supabase/supabase-js@2.89.0';
const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
type RawRound = {round_no:string;crash:number;commitment:string;server_seed:string;client_seeds:[string,string,string];round_ts:string};
function valid(x:unknown): x is RawRound {
 if(typeof x!=='object'||x===null)return false;
 const r=x as Record<string,unknown>;
 return typeof r.round_no==='string'&&r.round_no.length<=100&&typeof r.crash==='number'&&Number.isFinite(r.crash)&&r.crash>=1&&typeof r.commitment==='string'&&/^[a-f0-9]{64}$/.test(r.commitment)&&typeof r.server_seed==='string'&&r.server_seed.length<=4096&&Array.isArray(r.client_seeds)&&r.client_seeds.length===3&&r.client_seeds.every(s=>typeof s==='string'&&s.length<=4096)&&typeof r.round_ts==='string'&&Number.isFinite(Date.parse(r.round_ts));
}
Deno.serve(async req=>{
 const secret=Deno.env.get('INGEST_SECRET');
 if(!secret||req.headers.get('authorization')!==`Bearer ${secret}`) return new Response('Unauthorized',{status:401});
 const started=Date.now();let inserted=0,duplicates=0,errors=0;
 const {data:sessions,error}=await db.from('sessions').select('operator_id').eq('active',true).gt('expires_at',new Date().toISOString());
 if(error) return Response.json({status:'database_error'},{status:503});
 const ids=[...new Set((sessions??[]).map(s=>s.operator_id).filter(Boolean))];
 if(!ids.length)return Response.json({status:'idle',inserted:0});
 const {data:operators,error:opError}=await db.from('operators').select('id,tenant_id,endpoint,variant,adapter').in('id',ids).eq('enabled',true);
 if(opError)return Response.json({status:'database_error'},{status:503});
 const allowed=(Deno.env.get('OPERATOR_ALLOWED_HOSTS')??'').split(',').filter(Boolean);
 await Promise.allSettled((operators??[]).slice(0,8).map(async op=>{
 try{
  if(op.adapter!=='rest')throw new Error('Adapter requires external collector');
  const url=new URL(op.endpoint??'');
  if(url.protocol!=='https:'||url.port&&url.port!=='443'||url.username||url.password||!allowed.includes(url.hostname))throw new Error('Endpoint not allowlisted');
  if(op.variant==='auto')throw new Error('Variant unresolved; import calibration evidence first');
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(1200),headers:{accept:'application/json'}});
  if(!response.ok)throw new Error('Operator fetch failed');
  const reader=response.body?.getReader();if(!reader)throw new Error('Empty response');let size=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1048576){await reader.cancel();throw new Error('Payload too large')}chunks.push(value)}
  const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length}
  const payload:unknown=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(payload)||payload.length>100)throw new Error('Expected <=100 revealed rounds');
  for(const row of payload){
   if(!valid(row))throw new Error('Invalid round payload');
   const {data,error}=await db.rpc('ingest_round',{op:op.id,num:row.round_no,claimed:row.crash,commitment:row.commitment,server_seed:row.server_seed,clients:row.client_seeds,ts:row.round_ts,v:op.variant});
   if(error)throw new Error('Database verification failed');if(data)inserted++;else duplicates++;
  }
 }catch(e){errors++;await db.from('audit_log').insert({tenant_id:op.tenant_id,event:'INGEST_ERROR',details:{operator_id:op.id,reason:e instanceof Error?e.message:'Unknown error'}})}
 }));
 console.log(JSON.stringify({event:'ingest',inserted,duplicates,errors,duration_ms:Date.now()-started}));
 return Response.json({inserted,duplicates,errors});
});
