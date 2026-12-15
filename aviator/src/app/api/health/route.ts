import {serverDb} from '@/lib/supabase/server';
export async function GET(){
 const db=await serverDb();if(!db)return Response.json({status:'unconfigured'},{status:503});
 const {data:{user}}=await db.auth.getUser();if(!user)return Response.json({status:'authentication_required'},{status:401});
 const {data:membership,error}=await db.from('tenant_members').select('tenant_id').eq('user_id',user.id).limit(1).single();
 if(error||!membership)return Response.json({status:'workspace_required'},{status:409});
 const t=membership.tenant_id as string;
 const [latest,total,mismatches,model]=await Promise.all([
 db.from('rounds').select('ingest_ts').eq('tenant_id',t).order('ingest_ts',{ascending:false}).limit(1),
 db.from('rounds').select('id',{count:'exact',head:true}).eq('tenant_id',t),
 db.from('rounds').select('id',{count:'exact',head:true}).eq('tenant_id',t).eq('mismatch',true),
 db.from('models').select('created_at').eq('tenant_id',t).eq('enabled',true).order('created_at',{ascending:false}).limit(1)]);
 if([latest,total,mismatches,model].some(r=>r.error))return Response.json({status:'database_error'},{status:503});
 const lag=latest.data?.[0]?Date.now()-Date.parse(String(latest.data[0].ingest_ts)):null;
 return Response.json({status:lag===null?'idle':lag>10000?'degraded':'healthy',ingester_lag_ms:lag,verifier_mismatch_rate:total.count?(mismatches.count??0)/total.count:null,model_staleness_ms:model.data?.[0]?Date.now()-Date.parse(String(model.data[0].created_at)):null,verified_rounds:(total.count??0)-(mismatches.count??0)},{headers:{'cache-control':'no-store'}});
}
