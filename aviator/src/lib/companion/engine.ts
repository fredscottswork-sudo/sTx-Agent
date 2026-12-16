import {baseline} from '../domain/engine';
import {DEFAULT_RECIPE,projectSignal,recipeSchema,type Recipe,type GameSignal} from './protocol';
export type PaperForecast={roundId:string;createdAt:number;closesAt:number;origin:string;lower:number;upperExclusive:number;curve:ReturnType<typeof baseline>['curve'];confidence:'PROVISIONAL';decision:'SKIP';stake_fraction:0;outcome:number|null;scored:boolean;inBand:boolean|null;brier:number|null;invalid:boolean};
/** Local paper ledger only. No real-source calibration/verification claim and no ENTER path. */
export class CompanionEngine{
 origin:string|null=null;recipe:Recipe=DEFAULT_RECIPE;confirmed=false;active=false;lastSignal:GameSignal|null=null;lastReceivedAt:number|null=null;frames=0;matched=0;rejected=0;phase='WAIT';reason='Open the game, approve its message origin and start read-only capture.';
 records:PaperForecast[]=[];private terminal=new Set<string>();private seen=new Set<string>();private lastOrderedAt=0;
 start(origin:string,recipe:Recipe,confirmed:boolean){this.reset();this.origin=origin;this.recipe=recipeSchema.parse(recipe);this.confirmed=confirmed;this.active=true;this.reason=confirmed?'Waiting for a fresh, explicitly timed betting-open event.':'Capture only. Check round IDs and phases against the game before confirming the timing mapping.'}
 private reset(){this.records=[];this.terminal.clear();this.seen.clear();this.frames=0;this.matched=0;this.rejected=0;this.lastSignal=null;this.lastReceivedAt=null;this.lastOrderedAt=0;this.phase='WAIT'}
 stop(){this.active=false;this.phase='WAIT';this.reason='Capture stopped. Session data is not exported.'}
 disconnected(){this.active=false;this.phase='WAIT';this.reason='Game socket disconnected. Inspect the source and restart capture.'}
 ingest(text:string,now=Date.now()){
  if(!this.active)return;this.frames++;const event=projectSignal(text,this.recipe);if(!event){this.rejected++;return}this.matched++;this.lastSignal=event;this.lastReceivedAt=now;
  if(Math.abs(now-event.serverAt)>3000){this.phase='WAIT';this.reason='Game event is stale or its server clock differs by more than 3 seconds.';return}
  if(event.kind==='open'){
   if(event.serverAt<this.lastOrderedAt){this.phase='WAIT';this.reason='Out-of-order open event. No range issued.';return}
   this.lastOrderedAt=event.serverAt;
   const pending=this.records.at(-1);
   if(pending&&pending.roundId!==event.roundId&&pending.outcome===null&&now<pending.closesAt){this.phase='WAIT';this.reason='Overlapping open rounds. Check the round mapping.';return}
   if(this.terminal.has(event.roundId)||this.seen.has(event.roundId))return;
   this.phase='WAIT';
   if(!this.confirmed){this.reason='Timing mapping is not confirmed. No range issued.';return}
   const close=event.closesAt!;
   if(close-now<2000||close-now>30000||close<=event.serverAt){this.reason='Betting deadline is missing, closed, too close or unsupported. No range issued.';return}
   this.seen.add(event.roundId);if(this.seen.size>2000)this.seen.delete(this.seen.values().next().value!);
   // A fixed reference band from the configured 97% theoretical curve, not a fitted next-outcome model.
   this.records.push({roundId:event.roundId,createdAt:now,closesAt:close,origin:this.origin!,lower:1.2,upperExclusive:5,curve:baseline().curve,confidence:'PROVISIONAL',decision:'SKIP',stake_fraction:0,outcome:null,scored:false,inBand:null,brier:null,invalid:false});
   if(this.records.length>1000)this.records.shift();this.phase='OPEN';this.reason='Frozen reference range before the reported deadline. No validated positive edge; SKIP.';return;
  }
  this.lastOrderedAt=Math.max(this.lastOrderedAt,event.serverAt);
  this.terminal.add(event.roundId);if(this.terminal.size>2000)this.terminal.delete(this.terminal.values().next().value!);
  // A phase change of ANY round removes the currently actionable display.
  this.phase=event.kind==='running'?'RUNNING':'SETTLED';this.reason=event.kind==='running'?'Round has started. Range is no longer actionable.':'Completed result received. Waiting for the next timed open event.';
  const record=this.records.find(r=>r.roundId===event.roundId);if(!record)return;
  if(event.serverAt<record.closesAt||now<record.closesAt){record.invalid=true;this.reason='Phase changed before the mapped deadline. Timing mapping needs review; trial excluded.'}
  if(event.kind==='settled'&&record.outcome===null){record.outcome=event.crash!;if(record.invalid||record.createdAt>record.closesAt-2000)return;record.scored=true;record.inBand=event.crash!>=record.lower&&event.crash!<record.upperExclusive;record.brier=record.curve.reduce((sum,p)=>sum+(p.probability-Number(event.crash!>=p.target))**2,0)/record.curve.length}
 }
 view(now=Date.now()){
  const latest=this.records.at(-1),actionable=this.active&&this.confirmed&&this.phase==='OPEN'&&!!latest&&!latest.invalid&&latest.outcome===null&&now>=latest.createdAt&&now-latest.createdAt<=30000&&now<latest.closesAt-1000;
  const scored=this.records.filter(r=>r.scored),hits=scored.filter(r=>r.inBand).length;
  return{scope:'local-paper-reference-band',sourceVerified:false,modelValidated:false,aiRequired:false,liveEligible:false,origin:this.origin,active:this.active,mappingConfirmed:this.confirmed,phase:actionable?'OPEN':'WAIT',reason:actionable?this.reason:this.phase==='OPEN'?'Range expired or betting is closing. WAIT.':this.reason,range:actionable?{lower:latest!.lower,upperExclusive:latest!.upperExclusive,roundId:latest!.roundId,createdAt:latest!.createdAt,closesAt:latest!.closesAt,confidence:'PROVISIONAL',decision:'SKIP',stake_fraction:0}:null,lastSignal:this.lastSignal,lastReceivedAt:this.lastReceivedAt,frames:this.frames,matched:this.matched,rejected:this.rejected,issued:this.records.length,scored:scored.length,hits,meanWidth:scored.length?scored.reduce((s,r)=>s+r.upperExclusive-r.lower,0)/scored.length:null,meanBrier:scored.length?scored.reduce((s,r)=>s+r.brier!,0)/scored.length:null,records:this.records.slice(-20).map(r=>({roundId:r.roundId,lower:r.lower,upperExclusive:r.upperExclusive,outcome:r.outcome,scored:r.scored,inBand:r.inBand,invalid:r.invalid}))};
 }
 export(){return{schema:1,scope:'local-paper-reference-band',assurance:'Unverified source; user-confirmed field mapping; local timestamps only. Not independent validation.',aiRequired:false,retentionAssumption:.97,rangeRule:'Fixed reference band [1.2x,5x), not a trained point/range predictor',records:this.records.map(r=>({...r,curve:r.curve.map(p=>({...p}))}))}}
}
