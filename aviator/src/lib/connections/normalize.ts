import {z} from 'zod';
import {rawRoundSchema,type RawRound} from '../ingestion/adapters';
export type ObservedRound={round_no:string;crash:number;round_ts:string|null;fairness:'complete'|'missing-seeds';verifiedInput?:RawRound};
const idKeys=['round_no','roundId','round_id','gameId','game_id','id'];
const crashKeys=['crash','crashPoint','crash_point','crashMultiplier','crash_multiplier','multiplier','coefficient'];
const timeKeys=['round_ts','timestamp','created_at','createdAt','endedAt','endTime'];
const pick=(o:Record<string,unknown>,keys:readonly string[])=>keys.map(k=>o[k]).find(v=>v!==undefined&&v!==null);
function numeric(value:unknown):number|null{if(typeof value!=='number'&&typeof value!=='string')return null;const n=typeof value==='string'?Number(value.replace(/x$/i,'')):value;return Number.isFinite(n)&&n>=1&&n<=4.4e15?n:null}
function timestamp(value:unknown):string|null{
 if(typeof value!=='string'&&typeof value!=='number')return null;const n=typeof value==='number'?value<1e11?value*1000:value:value;
 const date=new Date(n);return Number.isFinite(date.getTime())?date.toISOString():null;
}
export function normalizeRound(value:unknown,settledContext=false):ObservedRound|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;const r=value as Record<string,unknown>;
 const roundNo=pick(r,idKeys),crash=numeric(pick(r,crashKeys));
 if(typeof roundNo==='number'&&!Number.isFinite(roundNo))return null;
 if((typeof roundNo!=='string'&&typeof roundNo!=='number')||(String(roundNo).length===0||String(roundNo).length>100)||crash===null)return null;
 const ts=timestamp(pick(r,timeKeys));
 const server=pick(r,['server_seed','serverSeed']);let clients=pick(r,['client_seeds','clientSeeds']);
 if(!clients&&['clientSeed1','clientSeed2','clientSeed3'].every(k=>typeof r[k]==='string'))clients=[r.clientSeed1,r.clientSeed2,r.clientSeed3];
 const parsed=rawRoundSchema.safeParse({round_no:String(roundNo),crash,round_ts:ts,server_seed:server,client_seeds:clients,commitment:pick(r,['commitment','hash_sha256_commitment','serverSeedHash','server_seed_hash'])});
 // A live multiplier tick is not a settled outcome. Require an explicit crash
 // field, a completed status/event, a history envelope, or full revealed inputs.
 const explicitCrash=crashKeys.slice(0,5).some(k=>numeric(r[k])!==null);
 const settled=typeof r.status==='string'&&/^(crashed|complete|completed|settled|finished|ended)$/i.test(r.status);
 if(!explicitCrash&&!settled&&!settledContext&&!parsed.success)return null;
 return{round_no:String(roundNo),crash,round_ts:ts,fairness:parsed.success?'complete':'missing-seeds',...(parsed.success?{verifiedInput:parsed.data}:{})};
}
export function extractRounds(payload:unknown,settledContext=false):ObservedRound[]{
 const output:ObservedRound[]=[];let nodes=0;
 const visit=(value:unknown,depth:number,settled:boolean)=>{
  if(depth>5||++nodes>1500||output.length>=100)return;
  const record=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
  const event=record?.event??record?.type;
  const ended=settled||(typeof event==='string'&&/(?:crashed|round[._ -]?(?:end|result|complete)|game[._ -]?(?:end|result))/i.test(event));
  const round=normalizeRound(value,ended);if(round){output.push(round);return}
  if(Array.isArray(value)){for(const child of value)visit(child,depth+1,ended)}
  else if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){if(/^(data|rounds|history|results|items|payload|result|message|games|events)$/i.test(key))visit(child,depth+1,ended||/^(history|results)$/i.test(key))}
 };
 visit(payload,0,settledContext);return [...new Map(output.map(r=>[r.round_no,r])).values()];
}
export function decodeFrame(input:string):ObservedRound[]{
 if(input.length>262144)return[];let text=input;
 // Engine.IO/Socket.IO event envelope, JSON messages, and ordinary arrays.
 if(/^42\s*\[/.test(text))text=text.slice(2);
 try{const parsed:unknown=JSON.parse(text);if(Array.isArray(parsed)&&typeof parsed[0]==='string')return extractRounds(parsed.slice(1),/(?:crashed|round[._ -]?(?:end|result|complete)|game[._ -]?(?:end|result))/i.test(parsed[0]));return extractRounds(parsed)}catch{return[]}
}
export const observationSchema=z.object({round_no:z.string().min(1).max(100),crash:z.number().finite().min(1),round_ts:z.string().nullable(),fairness:z.enum(['complete','missing-seeds']),verifiedInput:rawRoundSchema.optional()});
