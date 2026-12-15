import {z} from 'zod';
import {createHash} from 'node:crypto';
import type {ObservedRound} from '../connections/normalize';
export type HistoryRecipe={root:string;chip:string;multiplier:string;timestamp:string};
export type AnonymousChip={multiplier:string;timestamp:string};
/** Source timestamp + value is a LOW-assurance identity, not an operator round ID.
 * Timestamp-less chips are rejected rather than assigned an invented round time. */
const fullTimestamp=z.iso.datetime({offset:true});
export function anonymousObservation(chip:AnonymousChip):ObservedRound|null{
 const value=Number(chip.multiplier.trim().replace(/[x×]$/i,''));
 if(!Number.isFinite(value)||value<1||value>4.4e15||!fullTimestamp.safeParse(chip.timestamp).success)return null;
 const time=Date.parse(chip.timestamp);if(!Number.isFinite(time)||!/(Z|[+-]\d{2}:\d{2})$/.test(chip.timestamp))return null;
 const timestamp=new Date(time).toISOString();const id=createHash('sha256').update(`${timestamp}\0${value}`).digest('hex');
 return{round_no:`dom:${id}`,crash:value,round_ts:timestamp,fairness:'missing-seeds'};
}
/** Runs INSIDE an isolated Playwright page. Selectors must come from an inspected
 * history-only container. No live betPawa selectors have been verified yet.
 * Never collect player names, cookies, storage, credentials or fairness secrets. */
export function installHistoryObserver(recipe:HistoryRecipe){
 type State={drain:()=>AnonymousChip[];stop:()=>void};
 const scope=window as typeof window&{__aviatorAnonymousHistory?:State};
 scope.__aviatorAnonymousHistory?.stop();
 let queue:AnonymousChip[]=[],scheduled=false;const seen=new Set<string>();
 const scan=()=>{
  scheduled=false;
  for(const root of Array.from(document.querySelectorAll(recipe.root)).slice(0,4)){
   for(const chip of Array.from(root.querySelectorAll(recipe.chip)).slice(0,100)){
    const multiplier=chip.querySelector(recipe.multiplier)?.textContent?.trim();const element=chip.querySelector(recipe.timestamp);
    const timestamp=element?.getAttribute('datetime')??element?.getAttribute('data-round-ts')??element?.textContent?.trim();
    if(!multiplier||!timestamp||multiplier.length>40||timestamp.length>100)continue;
    const key=`${timestamp}\0${multiplier}`;if(seen.has(key))continue;seen.add(key);queue.push({multiplier,timestamp});
    if(seen.size>2000)seen.delete(seen.values().next().value!);if(queue.length>100)queue=queue.slice(-100);
   }
  }
 };
 const observer=new MutationObserver(()=>{if(!scheduled){scheduled=true;queueMicrotask(scan)}});
 observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['datetime','data-round-ts']});
 scope.__aviatorAnonymousHistory={drain:()=>{const result=queue;queue=[];return result},stop:()=>observer.disconnect()};scan();
 return true;
}
