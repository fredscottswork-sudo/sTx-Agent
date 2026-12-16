import {checkAccess,CollectorAccessError} from '../collectors/access';
import {publicFetch} from '../connections/network';
import {LAB_SOURCE,findLabMode,validateTable,buildLabReport,tableDigest,type LabReport} from './engine';
let cached:{until:number;report:LabReport}|null=null,inflight:Promise<LabReport>|null=null,retryAfter=0;
/** Fixed, public, keyless upstreams only. Single-flight + bounded responses and cooldown. */
export async function loadPublicLab(read:typeof publicFetch=publicFetch,now=Date.now()):Promise<LabReport>{
 if(cached&&cached.until>now)return cached.report;
 if(inflight)return inflight;
 if(now<retryAfter)throw new Error('UPSTREAM_COOLDOWN');
 inflight=(async()=>{
  const catalog=await read(LAB_SOURCE.catalogue,{maxBytes:32*1024*1024,timeout:20000,redirects:0});
  checkAccess(catalog.status,catalog.headers??{});
  if(catalog.status!==200)throw new Error('CATALOGUE_UNAVAILABLE');
  const mode=findLabMode(JSON.parse(catalog.text()));
  const response=await read(LAB_SOURCE.events,{maxBytes:3*1024*1024,timeout:15000,redirects:0});
  checkAccess(response.status,response.headers??{});
  if(response.status!==200)throw new Error('TABLE_UNAVAILABLE');
  const text=response.text(),table=validateTable(JSON.parse(text),mode);
  const report=buildLabReport(mode,table,new Date(now).toISOString(),tableDigest(text));
  cached={until:now+3600000,report};return report;
 })().catch(error=>{retryAfter=now+(error instanceof CollectorAccessError?error.cooldownMs:60000);throw error}).finally(()=>{inflight=null});
 return inflight;
}

export function publicLabError(error:unknown){
 const known=['CATALOGUE_INVALID','MODE_UNSUPPORTED','MODE_NOT_FOUND','TABLE_INCOMPLETE','TABLE_INVALID','WEIGHT_RANGE_MISMATCH','UPSTREAM_COOLDOWN','CATALOGUE_UNAVAILABLE','TABLE_UNAVAILABLE'];
 return error instanceof CollectorAccessError?`UPSTREAM_HTTP_${error.status}`:error instanceof Error&&known.includes(error.message)?error.message:'SOURCE_UNAVAILABLE_OR_SCHEMA_INVALID';
}
