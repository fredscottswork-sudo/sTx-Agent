import {baseline,smoothedCandidate,TARGETS} from '../domain/engine';
/** Fixed candidate, past-only 120-round window, disjoint 100-round error blocks. */
export function evaluateTier0(rows:readonly {at:number;crash:number;verified:boolean;dataset:string}[],dataset:string,retention=.97){
 if(rows.length>100000||rows.some((r,i)=>r.dataset!==dataset||!r.verified||!Number.isFinite(r.at)||!Number.isFinite(r.crash)||r.crash<1||(i>0&&r.at<=rows[i-1].at)))throw new Error('A single verified strictly chronological dataset is required');
 const differences:number[]=[],history:number[]=[];let candidate=0,reference=0;
 for(const row of rows){
  if(history.length>=120){const forecast=smoothedCandidate(history,retention),prior=baseline([],retention);let a=0,b=0;
   for(let j=0;j<TARGETS.length;j++){const y=Number(row.crash>=TARGETS[j]);a+=(forecast.curve[j].probability-y)**2/TARGETS.length;b+=(prior.curve[j].probability-y)**2/TARGETS.length}
   candidate+=a;reference+=b;differences.push(b-a);
  }
  history.push(row.crash);if(history.length>120)history.shift();
 }
 const blocks:number[]=[];for(let i=0;i+100<=differences.length;i+=100)blocks.push(differences.slice(i,i+100).reduce((a,b)=>a+b,0)/100);
 const mean=blocks.length?blocks.reduce((a,b)=>a+b,0)/blocks.length:0,variance=blocks.length>1?blocks.reduce((a,b)=>a+(b-mean)**2,0)/(blocks.length-1):0,lower=blocks.length>1?mean-1.96*Math.sqrt(variance/blocks.length):null;
 const eligible=differences.length>=5000&&lower!==null&&lower>.001;
 return{candidate:'dirichlet-1000-window-120',dataset,oos_rounds:differences.length,candidate_brier:differences.length?candidate/differences.length:null,reference_brier:differences.length?reference/differences.length:null,improvement_lower_95:lower,eligible,enabled:false,reason:eligible?'OFFLINE_PASS_ONLY · no registered artifact or independent provenance; deployment remains disabled.':differences.length<5000?'DISABLED · requires 5,000 chronological OOS rounds.':'DISABLED · lower 95% block Brier improvement must exceed 0.001.',prediction_kind:'theoretical-prior-active'};
}
