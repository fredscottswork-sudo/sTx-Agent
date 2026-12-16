import {captureSchema,VECTORS,type Vector,type ProbeResult} from './schema';
import {verifiedRounds,probeV1,probeV2,probeV3,probeV4,probeV5,probeV6,probeV7,probeV8} from './probes';
import {evaluateTier0} from './calibration';
const probes={V1:probeV1,V2:probeV2,V3:probeV3,V4:probeV4,V5:probeV5,V6:probeV6,V7:probeV7,V8:probeV8};
export async function runDeterminism(raw:unknown,{enabled=false,vectors=VECTORS}:{enabled?:boolean;vectors?:readonly Vector[]}={}){
 if(!enabled)throw new Error('DETERMINISM_PROBES flag is disabled');
 const data=captureSchema.parse(raw),rows:ProbeResult[]=[];
 for(const vector of [...new Set(vectors)])rows.push(await probes[vector](data));
 const verified=(await verifiedRounds(data.rounds)).sort((a,b)=>a.takeoff_ms-b.takeoff_ms);
 const calibration=evaluateTier0(verified.map(r=>({at:r.takeoff_ms,crash:r.crash,verified:true,dataset:data.dataset})),data.dataset);
 return{version:1,coverage:{exported:data.rounds.length,verified:verified.length,excluded:data.rounds.length-verified.length},calibration,dataset:data.dataset,operator_id:data.operator_id,capture_id:data.capture_id,provenance:'Declared export; not independent pre-round attestation',rows,activation:'NONE',contains_raw_seeds:false,network_requests:0,betting_actions:0};
}
