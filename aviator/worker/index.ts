/** Always-on process. Run only in a private worker with its own service-role key. */
import {CollectorAccessError} from '../src/lib/collectors/access';
import {randomUUID,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {collectBrowser,collectRest,collectWebSocket,delay,retryDelay} from '../src/lib/collectors/runtime';
import {instantiateVerifier} from '../src/lib/domain/wasm-kernel';
import type {ObservedRound} from '../src/lib/connections/normalize';
async function main(){
const url=process.env.SUPABASE_URL??process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key)throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the worker secret store.');
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}),owner=randomUUID(),shutdown=new AbortController();
process.on('SIGTERM',()=>shutdown.abort());process.on('SIGINT',()=>shutdown.abort());
const connectionSchema=z.object({id:z.string().uuid(),tenant_id:z.string().uuid(),operator_id:z.string().uuid(),endpoint:z.string(),transport:z.enum(['rest','websocket','browser']),failure_count:z.number(),observed_count:z.number(),verified_count:z.number()});
type Connection=z.infer<typeof connectionSchema>;
const bytes=await readFile(resolve(process.cwd(),'public/wasm/aviator_verifier_bg.wasm'));
if(createHash('sha256').update(bytes).digest('hex')!=='a18e3faf47d8b5978558cf1c2a8bd08645e9f9bf186a483edf853b5b90989a68')throw new Error('Verifier artifact integrity mismatch');
const kernel=instantiateVerifier(new Uint8Array(bytes));
const active=new Map<string,{controller:AbortController;done:Promise<void>}>();
async function run(connection:Connection,controller:AbortController,leaseOwner:string){
 const owner=leaseOwner;
 let observed=connection.observed_count,verified=connection.verified_count,lastNo:string|undefined,lastSeen:string|undefined,seen=new Set<string>(),failures=connection.failure_count;
 const {data:operator,error:opError}=await db.from('operators').select('variant').eq('id',connection.operator_id).single();if(opError)throw new Error('OPERATOR_UNAVAILABLE');
 let variant:string=operator.variant;
 const checkpoint=async(status:string,detail:string,release=false,cooldownMs=retryDelay(failures))=>{
  if(!release&&lastSeen&&Date.now()-Date.parse(lastSeen)>45000){status='connecting';detail='Transport connected; no new rounds in the last 45 seconds.'}
  const {data,error}=await db.from('connections').update({status,detail,observed_count:observed,verified_count:verified,...(lastNo?{last_round_no:lastNo,last_seen_at:lastSeen}:{}),failure_count:failures,lease_until:release?null:new Date(Date.now()+45000).toISOString(),...(release?{lease_owner:null,next_attempt_at:new Date(Date.now()+cooldownMs).toISOString()}:{})}).eq('id',connection.id).eq('lease_owner',owner).eq('enabled',true).select('id');
  if(error||!data?.length){controller.abort();throw new Error('LEASE_LOST')}
 };
 let chain=Promise.resolve();
 const persist=async(rows:ObservedRound[])=>{
  chain=chain.then(async()=>{for(const row of rows){
   if(controller.signal.aborted)return;
   // Bounded memory dedupe; DB uniqueness is the final authority after restarts.
   const identity=`${row.round_no}:${row.verifiedInput?'complete':'observed'}`;if(seen.has(identity))continue;
   const {data,error}=await db.from('round_observations').upsert({tenant_id:connection.tenant_id,connection_id:connection.id,round_no:row.round_no,crash:row.crash,round_ts:row.round_ts,fairness:row.fairness},{onConflict:'connection_id,round_no',ignoreDuplicates:true}).select('id');
   if(error)throw new Error('OBSERVATION_PERSIST_FAILED');
   if(data?.length)observed++;
   const raw=row.verifiedInput;
   if(raw){
    const actualCommitment=kernel.commitment(raw.server_seed);
    if(variant==='auto'){
     const matches=['spribe','studio'].filter(v=>actualCommitment===raw.commitment.toLowerCase()&&kernel.crash(raw.server_seed,...raw.client_seeds,v==='studio')===raw.crash);
     if(matches.length===1){variant=matches[0];const {error}=await db.from('operators').update({variant}).eq('id',connection.operator_id);if(error)throw new Error('CALIBRATION_PERSIST_FAILED')}
    }
    if(variant==='spribe'||variant==='studio'){
     const value=kernel.crash(raw.server_seed,...raw.client_seeds,variant==='studio');
     const {data:inserted,error}=await db.rpc('ingest_round_checked',{op:connection.operator_id,num:raw.round_no,claimed:raw.crash,commitment:raw.commitment.toLowerCase(),server_seed:raw.server_seed,clients:raw.client_seeds,ts:raw.round_ts,v:variant,wasm_value:value,wasm_commitment:actualCommitment});
     if(error)throw new Error('VERIFICATION_PERSIST_FAILED');if(inserted&&value===raw.crash&&actualCommitment===raw.commitment.toLowerCase())verified++;
    }
   }
   seen.add(identity);if(seen.size>2000)seen=new Set([...seen].slice(-1000));
   lastNo=row.round_no;lastSeen=new Date().toISOString();
  }
  failures=0;await checkpoint('live',verified?'Receiving rounds; complete seed inputs are independently checked by WASM and SQL.':'Receiving observed results. Full fairness seeds are not yet available for verified training.');});
  return chain;
 };
 const heartbeat=setInterval(()=>void checkpoint(lastSeen?'live':'connecting',lastSeen?'Collector heartbeat healthy.':'Connected; waiting for recognizable round messages.').catch(()=>controller.abort()),15000);
 try{
  const {data:secret,error}=await db.rpc('worker_connection_key',{c:connection.id});if(error)throw new Error('VAULT_UNAVAILABLE');
  const options={endpoint:connection.endpoint,key:typeof secret==='string'?secret:undefined,signal:controller.signal,onBatch:persist,onConnected:()=>checkpoint('connecting','Transport connected; waiting for recognizable round messages.')};
  await ({rest:collectRest,websocket:collectWebSocket,browser:collectBrowser}[connection.transport])(options);
 }catch(error){
  if(!controller.signal.aborted){
   failures++;const access=error instanceof CollectorAccessError?error:null;
   const code=error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'COLLECTOR_ERROR';
   const cooldown=access?.cooldownMs??(/AUTH/.test(code)?1800000:retryDelay(failures));
   const retryAt=new Date(Date.now()+cooldown).toISOString();
   await checkpoint(access||/AUTH|BROWSER_NOT|UNSUPPORTED/.test(code)?'blocked':'retrying',`${code}${access?` · HTTP ${access.status}`:''}. Next attempt: ${retryAt}. No access checks are bypassed.`,true,cooldown).catch(()=>{});
  }
 }finally{
  clearInterval(heartbeat);await chain.catch(()=>{});
  await db.from('connections').update({lease_owner:null,lease_until:null}).eq('id',connection.id).eq('lease_owner',owner);
 }
}
let modelJob:Promise<void>|null=null;
async function runModelJob(){
 const {data,error}=await db.rpc('claim_backtest',{worker:owner});if(error)throw new Error('JOB_CLAIM_FAILED');
 const job=z.array(z.object({id:z.string().uuid(),tenant_id:z.string().uuid(),config:z.object({operator_id:z.string().uuid()})})).parse(data)[0];if(!job)return;
 await new Promise<void>(resolveDone=>{
  const child=spawn(process.env.PYTHON_EXECUTABLE??'python3',['modelling/pipeline.py','--operator',job.config.operator_id,'--tenant',job.tenant_id,'--run-id',job.id,'--lease-owner',owner],{env:{...process.env,SUPABASE_URL:url},stdio:['ignore','ignore','ignore']});
  const heartbeat=setInterval(()=>{void db.from('backtests').update({lease_until:new Date(Date.now()+120000).toISOString()}).eq('id',job.id).eq('lease_owner',owner).eq('status','running').select('id').then(({data,error})=>{if(error||!data?.length)terminate()})},30000);
  let killTimer:ReturnType<typeof setTimeout>|undefined;const terminate=()=>{child.kill('SIGTERM');killTimer=setTimeout(()=>child.kill('SIGKILL'),10000)};const timeout=setTimeout(terminate,30*60*1000);const abort=terminate;shutdown.signal.addEventListener('abort',abort,{once:true});
  const finish=async()=>{clearInterval(heartbeat);clearTimeout(timeout);if(killTimer)clearTimeout(killTimer);shutdown.signal.removeEventListener('abort',abort);await db.from('backtests').update({status:'failed',error_code:'WORKER_JOB_INTERRUPTED',lease_until:null,lease_owner:null}).eq('id',job.id).eq('lease_owner',owner).eq('status','running');resolveDone()};
  child.on('error',()=>void finish());child.on('exit',()=>void finish());
 });
}
console.log(JSON.stringify({event:'worker_started',worker:owner}));
while(!shutdown.signal.aborted){
 try{
  const capacity=Math.max(0,Math.min(Number(process.env.COLLECTOR_CONCURRENCY)||2,4)-active.size);
  if(capacity){const leaseOwner=randomUUID();const {data,error}=await db.rpc('claim_connections',{worker:leaseOwner,capacity});if(error)throw new Error('CLAIM_FAILED');for(const c of z.array(connectionSchema).parse(data)){
   active.get(c.id)?.controller.abort();const controller=new AbortController();const done=run(c,controller,leaseOwner).catch(()=>{}).finally(()=>{if(active.get(c.id)?.controller===controller)active.delete(c.id)});active.set(c.id,{controller,done});
  }}
  if(!modelJob)modelJob=runModelJob().catch(()=>{}).finally(()=>{modelJob=null});
 }catch{console.error(JSON.stringify({event:'worker_control_plane_unavailable'}))}
 await delay(5000,shutdown.signal);
}
for(const task of active.values())task.controller.abort();await Promise.all([...active.values()].map(t=>t.done));await modelJob;

}
void main().catch(()=>{console.error('Worker startup failed. Check database configuration and the pinned verifier artifact.');process.exitCode=1});
