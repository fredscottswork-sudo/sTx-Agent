import {createHash,createHmac} from 'node:crypto';
import {z} from 'zod';
import {TARGETS} from '../domain/engine';
export const LAB_SOURCE={team:'paperclip',game:'balance',version:5,mode:'VERYLOW',docs:'https://stake-engine.com/fair/api',catalogue:'https://fair.engine.io/catalogue',events:'https://fair.engine.io/event/paperclip/balance/5/VERYLOW'} as const;
// Public documentation example only. Never use active/private player seed material.
const PUBLIC_EXAMPLE={clientSeed:'0a5fd1c5',serverSeed:'FCMv7wHdWcf6pfmtJ7tEERRQiHswwVNGrM_lT2YfW7E'};
const integer=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const eventSchema=z.object({event:integer,start:integer,end:integer,payout:integer});
export type TableEvent=z.infer<typeof eventSchema>;
export const modeSchema=z.object({name:z.string(),rtp:z.number().finite().min(0).max(1),events:integer,weight_range:integer});
export type LabMode=z.infer<typeof modeSchema>;
export function findLabMode(payload:unknown):LabMode{
 if(!Array.isArray(payload)||payload.length>20000)throw new Error('CATALOGUE_INVALID');
 const gameSchema=z.object({game:z.object({slug:z.string()}),publisher:z.object({slug:z.string()}),versions:z.array(z.object({version:integer,active:z.boolean(),modes:z.array(modeSchema)}))});
 for(const entry of payload){
  if(!entry||typeof entry!=='object')continue;
  const raw=entry as {game?:{slug?:unknown};publisher?:{slug?:unknown}};
  if(raw.game?.slug!==LAB_SOURCE.game||raw.publisher?.slug!==LAB_SOURCE.team)continue;
  const game=gameSchema.parse(entry),version=game.versions.find(v=>v.version===LAB_SOURCE.version);
  // This is a pinned historical math version, not a claim of current play availability.
  const mode=version?.modes.find(m=>m.name===LAB_SOURCE.mode);
  if(!mode||mode.events<1||mode.events>20000||mode.weight_range<1)throw new Error('MODE_UNSUPPORTED');
  return mode;
 }
 throw new Error('MODE_NOT_FOUND');
}
export function validateTable(payload:unknown,mode:LabMode):TableEvent[]{
 const table=z.array(eventSchema).min(1).max(20000).parse(payload);
 if(table.length!==mode.events)throw new Error('TABLE_INCOMPLETE');
 let end=0;for(const [i,row] of table.entries()){
  if(row.event!==i||row.start!==end||row.end<row.start)throw new Error('TABLE_INVALID');
  end=row.end;
 }
 if(end!==mode.weight_range)throw new Error('WEIGHT_RANGE_MISMATCH');
 return table;
}
const SPACE=1n<<128n;
/** Exact modulo preimage count, rather than assuming every residue is equally likely. */
export function rangeMass(start:bigint,end:bigint,total:bigint){
 const q=SPACE/total,r=SPACE%total,extra=(end<r?end:r)-start;
 return q*(end-start)+(extra>0n?extra:0n);
}
export function eventForRoll(table:readonly TableEvent[],roll:bigint){
 if(roll<0n||roll>=BigInt(table.at(-1)?.end??0))throw new Error('ROLL_OUT_OF_RANGE');
 let lo=0,hi=table.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(BigInt(table[mid].end)>roll)hi=mid;else lo=mid+1}
 return table[lo];
}
export function replayOutcome(table:readonly TableEvent[],clientSeed:string,serverSeed:string,nonce:number){
 const hash=createHmac('sha256',serverSeed).update(`${clientSeed}:${nonce}`,'utf8').digest('hex');
 const roll=BigInt(`0x${hash.slice(0,32)}`)%BigInt(table.at(-1)!.end);
 return{nonce,roll:roll.toString(),payout:eventForRoll(table,roll).payout/100};
}
export function buildLabReport(mode:LabMode,table:TableEvent[],retrievedAt:string,tableSha256:string){
 const total=BigInt(mode.weight_range),masses=table.map(row=>rangeMass(BigInt(row.start),BigInt(row.end),total));
 const probability=(mass:bigint)=>Number(mass)/Number(SPACE);
 const curve=TARGETS.map(target=>({target,probability:probability(table.reduce((sum,row,i)=>sum+(row.payout>=Math.round(target*100)?masses[i]:0n),0n))}));
 const expectedPayout=table.reduce((sum,row,i)=>sum+probability(masses[i])*row.payout/100,0);
 const replays=Array.from({length:1000},(_,i)=>replayOutcome(table,PUBLIC_EXAMPLE.clientSeed,PUBLIC_EXAMPLE.serverSeed,i+1));
 const calibration=curve.map(point=>{const hits=replays.filter(row=>row.payout>=point.target).length,p=point.probability,frequency=hits/replays.length;return{...point,hits,total:replays.length,frequency,brier:replays.reduce((sum,row)=>sum+(p-Number(row.payout>=point.target))**2,0)/replays.length,expectedBrier:p*(1-p)}});
 return{source:{...LAB_SOURCE,retrievedAt,tableSha256,eventCount:table.length,weightRange:String(mode.weight_range),publishedRtp:mode.rtp},scope:'published-distribution-lab' as const,aiRequired:false,liveRounds:0,expectedPayout,decision:{round_id:'not-a-live-round',tier:0,curve,cashout:null,stake_fraction:0,confidence:'BASELINE' as const,skip:true,reason:'Published outcome probabilities only; no live round feed or validated positive edge.'},replay:{scope:'public-documentation-seed-replay' as const,nonces:1000,seedSource:LAB_SOURCE.docs,calibration,preview:replays.slice(0,5)},note:'Balance is a stateless payout game, not SPRIBE Aviator. These are published-table probabilities and a public-example replay, not observed casino history, a calibrated live model, or proof of predictive improvement.'};
}
export type LabReport=ReturnType<typeof buildLabReport>;
export function tableDigest(text:string){return createHash('sha256').update(text,'utf8').digest('hex')}
