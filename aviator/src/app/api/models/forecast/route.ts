import {isFreshTimestamp} from '@/lib/models/freshness';
import {z} from 'zod';
import {serverDb} from '@/lib/supabase/server';
import {artifactSchema,inferResidual} from '@/lib/models/inference';
import {baseline} from '@/lib/domain/engine';
export async function GET(req:Request){
 const db=await serverDb();if(!db)return Response.json({error:'Database not configured'},{status:503});
 const op=z.string().uuid().safeParse(new URL(req.url).searchParams.get('operator'));if(!op.success)return Response.json({error:'Choose an operator'},{status:400});
 const {data:operator}=await db.from('operators').select('id,tenant_id,variant').eq('id',op.data).single();if(!operator)return Response.json({error:'Operator not found'},{status:404});
 const {data:rows,error}=await db.from('rounds').select('crash_verified,round_ts,round_no').eq('operator_id',op.data).eq('verified',true).order('round_ts',{ascending:false}).limit(128);
 if(error)return Response.json({error:'Round history unavailable'},{status:503});
 const receipt={operator_id:op.data,generated_at:new Date().toISOString(),based_on:rows?.[0]?{round_no:rows[0].round_no,round_ts:rows[0].round_ts}:null};
 const history=[...(rows??[])].reverse().map(r=>Number(r.crash_verified));const fallback=()=>Response.json({...receipt,forecast:baseline(history,operator.variant==='studio'?.96:.97),reason:'No eligible, fresh validated residual model; baseline active.'},{headers:{'cache-control':'no-store'}});
 const {data:models}=await db.from('models').select('artifact_path,git_sha,created_at').eq('tenant_id',operator.tenant_id).eq('enabled',true).eq('operator_id',op.data).order('created_at',{ascending:false}).limit(1);
 const candidate=models?.[0];if(!rows?.[0]||!isFreshTimestamp(rows[0].round_ts,120000))return fallback();
 if(!candidate?.artifact_path||history.length<128||!isFreshTimestamp(candidate.created_at,7*86400000))return fallback();
 // Private storage is read with the caller's JWT/RLS, never a public artifact URL.
 const {data:blob}=await db.storage.from('model-artifacts').download(candidate.artifact_path);if(!blob||blob.size>262144)return fallback();
 try{
  const artifact=artifactSchema.parse(JSON.parse(await blob.text()));
  if(artifact.operator_id!==op.data||artifact.tenant_id!==operator.tenant_id||artifact.variant!==operator.variant||artifact.git_sha!==candidate.git_sha||!isFreshTimestamp(artifact.evaluated_through,7*86400000)||Date.parse(rows?.[0]?.round_ts??'')<=Date.parse(artifact.evaluated_through))return fallback();
  return Response.json({...receipt,forecast:inferResidual(artifact,history),reason:'Independent holdout gate passed.'},{headers:{'cache-control':'no-store'}});
 }catch{return fallback()}
}
