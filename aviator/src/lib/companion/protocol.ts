import {z} from 'zod';
const path=z.string().max(100).regex(/^(?:[A-Za-z][A-Za-z0-9_]*)(?:\.[A-Za-z][A-Za-z0-9_]*){0,5}$|^$/).refine(p=>!/(?:token|secret|password|cookie|storage|wallet|balance|player|user|__proto__|constructor|prototype)/i.test(p));
const names=z.array(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.:-]{0,60}$/)).min(1).max(8);
export const recipeSchema=z.object({eventPath:path.min(1),dataPath:path,roundPath:path.min(1),timePath:path.min(1),closePath:path.min(1),resultPath:path.min(1),events:z.object({open:names,running:names,settled:names})}).strict().refine(r=>new Set([...r.events.open,...r.events.running,...r.events.settled]).size===r.events.open.length+r.events.running.length+r.events.settled.length);
export type Recipe=z.infer<typeof recipeSchema>;
// Generic JSON contract, not an inspected betPawa/Spribe protocol recipe.
export const DEFAULT_RECIPE:Recipe={eventPath:'event',dataPath:'',roundPath:'roundId',timePath:'timestamp',closePath:'bettingClosesAt',resultPath:'crashPoint',events:{open:['round.open'],running:['round.started'],settled:['round.settled']}};
export type GameSignal={kind:'open'|'running'|'settled';roundId:string;serverAt:number;closesAt?:number;crash?:number};
function field(object:unknown,path:string):unknown{let value=object;for(const part of path?path.split('.'):[]){if(!value||typeof value!=='object'||Array.isArray(value)||!Object.hasOwn(value,part))return;value=(value as Record<string,unknown>)[part]}return value}
function time(value:unknown){if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=1e12&&value<=9e15)return value;if(typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)){const n=Date.parse(value);if(Number.isFinite(n))return n}return null}
/** Project only explicit round fields. Raw frames, credentials, seeds and account data never leave this function. */
export function projectSignal(text:string,recipe:Recipe):GameSignal|null{
 if(Buffer.byteLength(text,'utf8')>65536)return null;
 try{
  let raw:unknown=JSON.parse(/^42\s*\[/.test(text)?text.slice(2):text),event:unknown;
  if(Array.isArray(raw)&&raw.length===2&&typeof raw[0]==='string'){event=raw[0];raw=raw[1]}else event=field(raw,recipe.eventPath);
  const kind=(['open','running','settled'] as const).find(k=>typeof event==='string'&&recipe.events[k].includes(event));if(!kind)return null;
  const data=field(raw,recipe.dataPath),id=field(data,recipe.roundPath),serverAt=time(field(data,recipe.timePath));
  // Restrict identity to ordinary numeric/UUID round IDs, not arbitrary tokens or player names.
  const roundId=typeof id==='number'&&Number.isSafeInteger(id)&&id>=0?String(id):typeof id==='string'?id:'';
  if(!/^(?:\d{1,24}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(roundId)||serverAt===null)return null;
  if(kind==='open'){const closesAt=time(field(data,recipe.closePath));return closesAt===null?null:{kind,roundId,serverAt,closesAt}}
  if(kind==='settled'){const value=field(data,recipe.resultPath),crash=typeof value==='number'?value:typeof value==='string'&&/^\d+(?:\.\d+)?x?$/.test(value)?Number(value.replace(/x$/,'')):NaN;return Number.isFinite(crash)&&crash>=1&&crash<=1e6?{kind,roundId,serverAt,crash}:null}
  return{kind,roundId,serverAt};
 }catch{return null}
}
export function captureOrigin(input:string){try{const u=new URL(input);if(!['https:','wss:'].includes(u.protocol)||u.username||u.password||u.port||!u.hostname.includes('.')||/^[\d.]+$/.test(u.hostname)||u.hostname.includes(':')||/(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(u.hostname)||u.hostname.endsWith('.local'))return null;return`https://${u.hostname.toLowerCase()}`}catch{return null}}
