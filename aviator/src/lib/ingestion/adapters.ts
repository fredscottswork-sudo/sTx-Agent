import {z} from 'zod';
import {verifyRound,detectVariant,type Variant} from '../domain/verifier';
export const rawRoundSchema=z.object({round_no:z.string().min(1).max(100),crash:z.number().finite().min(1),commitment:z.string().regex(/^[a-f0-9]{64}$/i),server_seed:z.string().max(4096),client_seeds:z.tuple([z.string().max(4096),z.string().max(4096),z.string().max(4096)]),round_ts:z.iso.datetime({offset:true})});
export type RawRound=z.infer<typeof rawRoundSchema>;
export interface OperatorAdapter {
 readonly transport:'rest'|'websocket'|'dom';
 rounds(signal:AbortSignal):AsyncIterable<RawRound>;
}
export class RestAdapter implements OperatorAdapter {
 readonly transport='rest';
 constructor(private readonly read:()=>Promise<unknown>,private readonly interval=1500){}
 async *rounds(signal:AbortSignal){
  while(!signal.aborted){
   const batch=z.array(rawRoundSchema).max(100).parse(await this.read());
   for(const round of batch){if(signal.aborted)return;yield round}
   await new Promise<void>(resolve=>{const end=()=>{clearTimeout(timer);signal.removeEventListener('abort',end);resolve()};const timer=setTimeout(end,this.interval);signal.addEventListener('abort',end,{once:true});if(signal.aborted)end()});
  }
 }
}
/** Persistent websocket collector for a separately provisioned worker, not Edge cron. */
export class WebSocketAdapter implements OperatorAdapter {
 readonly transport='websocket';
 constructor(private readonly messages:(signal:AbortSignal)=>AsyncIterable<unknown>){}
 async *rounds(signal:AbortSignal){for await(const message of this.messages(signal))yield rawRoundSchema.parse(message)}
}
/** DOM extraction is supplied by an authorized browser collector. Never fabricates seeds. */
export class DomAdapter implements OperatorAdapter {
 readonly transport='dom';
 constructor(private readonly snapshots:(signal:AbortSignal)=>AsyncIterable<unknown>){}
 async *rounds(signal:AbortSignal){for await(const snapshot of this.snapshots(signal))yield rawRoundSchema.parse(snapshot)}
}
export async function verifyPayload(raw:unknown,variant:Variant|'auto'){
 const round=rawRoundSchema.parse(raw),seeds={server:round.server_seed,clients:round.client_seeds};
 const resolved=variant==='auto'?await detectVariant(seeds,round.commitment,round.crash):variant;
 if(!resolved)return {status:'unresolved' as const,round};
 const result=await verifyRound(seeds,round.commitment,round.crash,resolved);
 return {status:result.verified?'verified' as const:'quarantined' as const,round,variant:resolved,result};
}
