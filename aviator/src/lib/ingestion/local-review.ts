import {z} from 'zod';
import {TARGETS} from '../domain/engine';
import {verifyPayload} from './adapters';
import type {Variant} from '../domain/verifier';
export const REVIEW_MAX_BYTES=2*1024*1024;
const rowSchema=z.strictObject({round_no:z.string().min(1).max(100),crash:z.number().finite().min(1).max(4.4e15),round_ts:z.iso.datetime({offset:true}).nullable().optional(),commitment:z.string().regex(/^[a-f0-9]{64}$/i).optional(),server_seed:z.string().max(4096).optional(),client_seeds:z.tuple([z.string().max(4096),z.string().max(4096),z.string().max(4096)]).optional()});
export type ReviewRow={round_no:string;status:'observed'|'verified'|'quarantined'|'unresolved';computed:number|null;variant:Variant|null};
/** Local completed-round analysis only. No ledger writes, pre-round attestation or model activation. */
export async function reviewCapture(text:string,variant:Variant|'auto'){
 if(new TextEncoder().encode(text).length>REVIEW_MAX_BYTES)throw new Error('Choose a JSON file of at most 2 MiB.');
 let json:unknown;try{json=JSON.parse(text)}catch{throw new Error('Invalid JSON. Expected an array of completed round records.')}
 const parsed=z.array(rowSchema).min(1).max(500).safeParse(json);
 if(!parsed.success)throw new Error('Expected 1–500 records with round_no and crash. Use only the documented fields; do not include cookies, tokens or account data.');
 const seen=new Set<string>();for(const row of parsed.data){if(seen.has(row.round_no))throw new Error('Duplicate round_no. Use one record per completed round.');seen.add(row.round_no)}
 const rows:ReviewRow[]=[];
 for(const row of parsed.data){
  const hasEvidence=row.commitment!==undefined||row.server_seed!==undefined||row.client_seeds!==undefined;
  if(!hasEvidence){rows.push({round_no:row.round_no,status:'observed',computed:null,variant:null});continue}
  if(row.commitment===undefined||row.server_seed===undefined||row.client_seeds===undefined||!row.round_ts){rows.push({round_no:row.round_no,status:'unresolved',computed:null,variant:null});continue}
  const result=await verifyPayload(row,variant);
  // Require exact published cents, not a rounded near-match.
  const exact=result.status!=='unresolved'&&result.result.crash===row.crash;
  rows.push({round_no:row.round_no,status:result.status==='verified'&&!exact?'quarantined':result.status,computed:result.status==='unresolved'?null:result.result.crash,variant:result.status==='unresolved'?null:result.variant});
 }
 const verifiedIds=new Set(rows.filter(r=>r.status==='verified').map(r=>r.round_no));
 const checked=parsed.data.filter(r=>verifiedIds.has(r.round_no));
 const curve=TARGETS.map(target=>{
  const hits=checked.filter(r=>r.crash>=target).length,n=checked.length;
  if(!n)return{target,hits,total:0,observed:null,lower:null,upper:null};
  const p=hits/n,z=1.959963984540054,den=1+z*z/n,center=(p+z*z/(2*n))/den,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
  return{target,hits,total:n,observed:p,lower:Math.max(0,center-half),upper:Math.min(1,center+half)};
 });
 return{scope:'local-post-round-review' as const,live_eligible:false as const,skip:true as const,counts:{total:rows.length,observed:rows.filter(r=>r.status==='observed').length,verified:checked.length,quarantined:rows.filter(r=>r.status==='quarantined').length,unresolved:rows.filter(r=>r.status==='unresolved').length},rows,curve,note:'Seed consistency is checked locally. Source authenticity and pre-round commitment timing are not attested. No trained model or live feed is enabled.'};
}
export type CaptureReview=Awaited<ReturnType<typeof reviewCapture>>;
