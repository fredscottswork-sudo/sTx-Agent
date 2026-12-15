import { createClient } from 'npm:@supabase/supabase-js@2.89.0';
const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
type RawRound = {round_no:string;crash:number;commitment:string;server_seed:string;client_seeds:[string,string,string];round_ts:string};
function valid(x:unknown): x is RawRound {
 if(typeof x!=='object'||x===null)return false;
 const r=x as Record<string,unknown>;
 return typeof r.round_no==='string'&&r.round_no.length<=100&&typeof r.crash==='number'&&Number.isFinite(r.crash)&&r.crash>=1&&typeof r.commitment==='string'&&/^[a-f0-9]{64}$/.test(r.commitment)&&typeof r.server_seed==='string'&&r.server_seed.length<=4096&&Array.isArray(r.client_seeds)&&r.client_seeds.length===3&&r.client_seeds.every(s=>typeof s==='string'&&s.length<=4096)&&typeof r.round_ts==='string'&&Number.isFinite(Date.parse(r.round_ts));
}
/** Minimal, typed ABI bridge for the pinned wasm-bindgen build. */
function instantiateVerifier(bytes:BufferSource){
 type Exports={memory:WebAssembly.Memory;__wbindgen_malloc:(size:number,align:number)=>number;__wbindgen_free:(ptr:number,len:number,align:number)=>void;__wbindgen_externrefs:WebAssembly.Table;__wbindgen_start:()=>void;crash:(...args:number[])=>number;commitment:(ptr:number,len:number)=>[number,number]};
 let wasm:Exports;const encoder=new TextEncoder(),decoder=new TextDecoder();
 const read=(p:number,n:number)=>decoder.decode(new Uint8Array(wasm.memory.buffer,p,n));
 const imports={'./aviator_verifier_bg.js':{
  __wbg_Error_208446807d0d1e30:(p:number,n:number)=>new Error(read(p,n)),
  __wbindgen_init_externref_table:()=>{const t=wasm.__wbindgen_externrefs;[undefined,null,true,false].forEach((v,i)=>t.set(1024+i,v));t.set(0,undefined)}
 }};
 wasm=new WebAssembly.Instance(new WebAssembly.Module(bytes),imports).exports as unknown as Exports;wasm.__wbindgen_start();
 const pass=(text:string):[number,number]=>{const value=encoder.encode(text);const p=wasm.__wbindgen_malloc(value.length,1);new Uint8Array(wasm.memory.buffer,p,value.length).set(value);return[p,value.length]};
 return {crash:(server:string,c1:string,c2:string,c3:string,studio:boolean)=>wasm.crash(...pass(server),...pass(c1),...pass(c2),...pass(c3),Number(studio)),commitment:(server:string)=>{const [p,n]=wasm.commitment(...pass(server));try{return read(p,n)}finally{wasm.__wbindgen_free(p,n,1)}}};
}

let cachedKernel: Promise<ReturnType<typeof instantiateVerifier>>|null=null;
function loadKernel(){
 if(!cachedKernel)cachedKernel=(async()=>{
  const response=await fetch('https://api.github.com/repos/fredscottswork-sudo/sTx-Agent/contents/aviator/public/wasm/aviator_verifier_bg.wasm?ref=08ef059db3cb238c0a85967e3ee5a793d2e4a5e9',{headers:{accept:'application/vnd.github+json'},signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw new Error('Verifier artifact unavailable');
  const payload=await response.json();if(payload.encoding!=='base64'||typeof payload.content!=='string'||payload.size>100000)throw new Error('Invalid verifier artifact');
  const bytes=Uint8Array.from(atob(payload.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!=='a18e3faf47d8b5978558cf1c2a8bd08645e9f9bf186a483edf853b5b90989a68')throw new Error('Verifier integrity mismatch');
  return instantiateVerifier(bytes);
 })().catch(e=>{cachedKernel=null;throw e});
 return cachedKernel;
}
Deno.serve(async req=>{
 const secret=Deno.env.get('INGEST_SECRET');
 if(!secret||req.headers.get('authorization')!==`Bearer ${secret}`) return new Response('Unauthorized',{status:401});
 let kernel;try{kernel=await loadKernel()}catch{return Response.json({status:'verifier_unavailable'},{status:503})}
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
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(1200),headers:{accept:'application/json'}});
  if(!response.ok)throw new Error('Operator fetch failed');
  const reader=response.body?.getReader();if(!reader)throw new Error('Empty response');let size=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1048576){await reader.cancel();throw new Error('Payload too large')}chunks.push(value)}
  const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length}
  const payload:unknown=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(payload)||payload.length>100)throw new Error('Expected <=100 revealed rounds');
  for(const row of payload){
   if(!valid(row))throw new Error('Invalid round payload');
   const actualCommitment=kernel.commitment(row.server_seed);
   if(op.variant==='auto'){
    const variants=['spribe','studio'].filter(v=>actualCommitment===row.commitment&&kernel.crash(row.server_seed,...row.client_seeds,v==='studio')===row.crash);
    if(variants.length!==1)throw new Error('Variant unresolved: missing non-ambiguous seed vector');
    op.variant=variants[0];const {error:variantError}=await db.from('operators').update({variant:op.variant}).eq('id',op.id);if(variantError)throw new Error('Variant calibration failed');
   }
   const computed=kernel.crash(row.server_seed,...row.client_seeds,op.variant==='studio');
   const {data,error}=await db.rpc('ingest_round_checked',{op:op.id,num:row.round_no,claimed:row.crash,commitment:row.commitment,server_seed:row.server_seed,clients:row.client_seeds,ts:row.round_ts,v:op.variant,wasm_value:computed,wasm_commitment:actualCommitment});
   if(error)throw new Error('Database verification failed');if(data)inserted++;else duplicates++;
  }
 }catch(e){errors++;await db.from('audit_log').insert({tenant_id:op.tenant_id,event:'INGEST_ERROR',details:{operator_id:op.id,reason:e instanceof Error?e.message:'Unknown error'}})}
 }));
 console.log(JSON.stringify({event:'ingest',inserted,duplicates,errors,duration_ms:Date.now()-started}));
 return Response.json({inserted,duplicates,errors});
});
