import {z} from 'zod';
import {TARGETS} from '../domain/engine';
import {isFreshTimestamp} from './freshness';
const curve=z.array(z.object({target:z.number(),probability:z.number().finite().min(0).max(1)})).length(TARGETS.length).refine(points=>points.every((point,i)=>point.target===TARGETS[i]&&(!i||point.probability<=points[i-1].probability)));
export const nextOddsSchema=z.object({operator_id:z.string().uuid(),generated_at:z.iso.datetime(),based_on:z.object({round_no:z.string(),round_ts:z.iso.datetime()}).nullable(),forecast:z.object({tier:z.union([z.literal(0),z.literal(4)]),confidence:z.enum(['BASELINE','VALIDATED']),curve}).refine(f=>f.confidence==='BASELINE'?f.tier===0:f.tier===4)});
export type NextOdds=z.infer<typeof nextOddsSchema>;
/** A forecast is one short-lived snapshot, never a completed-round result. */
export function usableNextOdds(snapshot:NextOdds|null,operator:string|undefined,latestRound:string|undefined,live:boolean,receivedAt:number,now=Date.now()){
 return !!(snapshot&&live&&snapshot.operator_id===operator&&snapshot.based_on&&snapshot.based_on.round_no===latestRound&&isFreshTimestamp(snapshot.based_on.round_ts,120000,now)&&isFreshTimestamp(snapshot.generated_at,30000,now)&&isFreshTimestamp(receivedAt,30000,now,0));
}
export function oddsPercent(probability:number){return probability>0&&probability<.001?'<0.1%':`${(probability*100).toFixed(1)}%`}
