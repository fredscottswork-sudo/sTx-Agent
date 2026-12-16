/** Offline diagnostics. No network, endpoint enumeration, bets or cashout actions. */
import {digest,verifyRound} from '../domain/verifier';
import {type Capture,type Round,type ProbeResult,result} from './schema';
export async function verifiedRounds(rows:readonly Round[]):Promise<Round[]>{
 const valid:Round[]=[];for(const r of rows){const v=await verifyRound({server:r.server_seed,clients:r.client_seeds},r.commitment,r.crash,'spribe');if(v.verified&&v.crash===r.crash)valid.push(r)}return valid;
}
function groupedEvents(d:Capture){const groups=new Map<string,Capture['events']>();for(const e of d.events){const rows=groups.get(e.round_id)??[];rows.push(e);groups.set(e.round_id,rows)}return groups}
// A report may confirm an observation in an export, never its independent provenance.
export async function probeV1(d:Capture):Promise<ProbeResult>{
 const valid=await verifiedRounds(d.rounds);let findings=0;const covered=new Set<string>(),grouped=groupedEvents(d);
 for(const r of valid){const events=(grouped.get(r.id)??[]).filter(e=>e.kind!=='signal'&&e.received_ms-e.clock_uncertainty_ms>=r.commitment_ms&&e.received_ms+e.clock_uncertainty_ms<r.takeoff_ms);if(events.length)covered.add(r.id);if(events.some(e=>e.seed_candidates.includes(r.server_seed)))findings++}
 return result('V1',covered.size,200,findings,d.complete_vectors.includes('V1'),'Exact seed matches before takeoff only; SHA-256 strings and during-flight reveals do not establish pre-takeoff knowledge. Export timestamps are declared, not independently attested.');
}
export async function probeV4(d:Capture):Promise<ProbeResult>{
 const valid=await verifiedRounds(d.rounds);let findings=0,preTakeoff=0;const covered=new Set<string>(),grouped=groupedEvents(d);
 for(const r of valid){const events=(grouped.get(r.id)??[]).filter(e=>e.kind==='http'&&e.received_ms-e.clock_uncertainty_ms>=r.commitment_ms&&e.received_ms+e.clock_uncertainty_ms<r.settled_ms);if(events.length)covered.add(r.id);const matches=events.filter(e=>e.final_result&&e.result===r.crash);if(matches.length)findings++;if(matches.some(e=>e.received_ms+e.clock_uncertainty_ms<r.takeoff_ms))preTakeoff++}
 return result('V4',covered.size,200,findings,d.complete_vectors.includes('V4'),'Only explicitly final result fields matching verified outcomes count. No polling is performed. Early result availability does not demonstrate cashout acceptance.',{pre_takeoff_matches:preTakeoff});
}
async function timing(d:Capture,vector:'V5'|'V8'):Promise<ProbeResult>{
 const valid=new Map((await verifiedRounds(d.rounds)).map(r=>[r.id,r]));const deltas=new Map<string,number>();
 for(const e of d.events){const r=valid.get(e.round_id);if(!r||!e.final_result||e.result!==r.crash||e.dom_crash_ms===undefined||e.dom_crash_ms<r.settled_ms||e.received_ms<r.commitment_ms||(vector==='V5'&&e.kind!=='ws')||(vector==='V8'&&e.kind==='http'))continue;
 const delta=e.dom_crash_ms-e.received_ms-2*e.clock_uncertainty_ms;deltas.set(r.id,Math.max(deltas.get(r.id)??-Infinity,delta))}
 const values=[...deltas.values()],cutoff=vector==='V5'?150:0;
 return result(vector,values.length,200,values.filter(v=>v>cutoff).length,d.complete_vectors.includes(vector),'Same-clock result-arrival versus DOM-render lead, adjusted for timestamp uncertainty. Hash-only frames do not count. No server cashout deadline, network round trip or accepted action was measured; no execution edge established.',{maximum_conservative_lead_ms:values.length?Math.max(...values):null,threshold_ms:cutoff});
}
export const probeV5=(d:Capture)=>timing(d,'V5');
export const probeV8=(d:Capture)=>timing(d,'V8');
export async function probeV2(d:Capture):Promise<ProbeResult>{
 const valid=(await verifiedRounds(d.rounds)).sort((a,b)=>a.sequence-b.sequence);let pairs=0,sha256=0,sha512=0,reverse=0;
 for(let i=1;i<valid.length;i++){const prev=valid[i-1],next=valid[i];if(next.sequence!==prev.sequence+1||prev.settled_ms>=next.takeoff_ms)continue;pairs++;
 if(await digest('SHA-256',prev.server_seed)===next.server_seed)sha256++;
 if(await digest('SHA-512',prev.server_seed)===next.server_seed)sha512++;
 if(await digest('SHA-256',next.server_seed)===prev.server_seed||await digest('SHA-512',next.server_seed)===prev.server_seed)reverse++}
 return result('V2',pairs,499,sha256+sha512,d.complete_vectors.includes('V2'),'Tests 499 consecutive transitions across 500 rounds. Forward links are findings, not proof that a relation continues or that future client seeds are known. Reverse links are reported separately.',{sha256_forward:sha256,sha512_forward:sha512,reverse_links:reverse});
}
export async function probeV3(d:Capture):Promise<ProbeResult>{
 const valid=await verifiedRounds(d.rounds),unique=new Set(valid.map(r=>r.server_seed));
 return result('V3',valid.length,1000,valid.length-unique.size,d.complete_vectors.includes('V3'),'Duplicate server seeds only. No seat occupation or betting is performed; all three future client inputs would still require evidence.',{unique_seeds:unique.size});
}
export async function probeV6(d:Capture):Promise<ProbeResult>{
 const valid=(await verifiedRounds(d.rounds)).sort((a,b)=>a.sequence-b.sequence),counts=new Map<string,number>(),lengths=new Set<number>();let total=0,numeric=0,constant=0;
 for(const r of valid){lengths.add(r.server_seed.length);if(/^\d+$/.test(r.server_seed))numeric++;if(new Set(r.server_seed).size===1)constant++;for(const c of r.server_seed){counts.set(c,(counts.get(c)??0)+1);total++}}
 const base62=/^[A-Za-z0-9]+$/;const allBase62=valid.length>0&&valid.every(r=>base62.test(r.server_seed));const expected=total/62;
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
 const chiSquare=allBase62&&expected>=5?[...alphabet].reduce((s,c)=>s+((counts.get(c)??0)-expected)**2/expected,0):null;
 const entropy=total?-[...counts.values()].reduce((s,c)=>s+(c/total)*Math.log2(c/total),0):null;
 let numericPairs=0,unitDeltas=0;for(let i=1;i<valid.length;i++){const a=valid[i-1],b=valid[i];if(b.sequence===a.sequence+1&&/^\d{1,30}$/.test(a.server_seed)&&/^\d{1,30}$/.test(b.server_seed)){numericPairs++;if(BigInt(b.server_seed)-BigInt(a.server_seed)===1n)unitDeltas++}}
 // These descriptive tests cannot refute every possible weak generator.
 return result('V6',valid.length,1000,0,false,'Generator recoverability remains UNTESTED. Character statistics, format anomalies and numeric deltas do not determine effective seed entropy. No candidate search or live commitment recovery is performed.',{distinct_lengths:lengths.size,base62_chi_square_df61:chiSquare,character_entropy_bits:entropy,numeric_seeds:numeric,constant_character_seeds:constant,numeric_consecutive_pairs:numericPairs,unit_numeric_deltas:unitDeltas});
}
export async function probeV7(d:Capture):Promise<ProbeResult>{
 const a=await verifiedRounds(d.rounds),b=await verifiedRounds(d.comparison?.rounds??[]),seeds=new Set(b.map(r=>r.server_seed)),overlap=new Set(a.filter(r=>seeds.has(r.server_seed)).map(r=>r.server_seed));
 return result('V7',Math.min(a.length,b.length),1000,overlap.size,!!d.comparison&&d.complete_vectors.includes('V7'),'Compares explicitly supplied datasets only. No sibling host or path enumeration. Overlap is not proof of concurrent live inputs; absence covers only this pair of exports.',{comparison_verified_rounds:b.length,shared_unique_seeds:overlap.size});
}
