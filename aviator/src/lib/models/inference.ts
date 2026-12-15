import {z} from 'zod';
import {TARGETS,type Forecast} from '../domain/engine';
const vector=z.array(z.number().finite()).length(10);
const calibration=z.object({slope:vector,intercept:vector});
const model=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('ridge-logistic'),mean:z.array(z.number().finite()).length(13),scale:z.array(z.number().finite().positive()).length(13),weights:z.array(vector).length(14),calibration}),
 z.object({kind:z.literal('boosted-stumps'),base_logits:vector,stumps:z.array(z.object({feature:z.number().int().min(0).max(12),threshold:z.number().finite(),left:vector,right:vector})).max(40),calibration})
]);
export const artifactSchema=z.object({version:z.literal(1),feature_version:z.literal('lagged-log-survival-v1'),targets:z.array(z.number()).length(10).refine(v=>v.every((t,i)=>t===TARGETS[i])),enabled:z.literal(true),operator_id:z.string().uuid(),tenant_id:z.string().uuid(),variant:z.enum(['spribe','studio']),git_sha:z.string(),evaluated_through:z.iso.datetime({offset:true}),trained_through:z.iso.datetime({offset:true}),model,evaluation:z.object({enabled:z.literal(true),verified_rounds:z.number().min(25000),oos_rounds:z.number().min(5000),improvement_lower_95:z.number().gt(.001),candidate_brier:z.number().nonnegative(),baseline_brier:z.number().nonnegative()})});
export type Artifact=z.infer<typeof artifactSchema>;
export function lagFeatures(history:readonly number[]):number[]{
 if(history.some(n=>!Number.isFinite(n)||n<1))throw new Error('Invalid history');
 const log=history.map(v=>Math.log(Math.min(v,1000))),features=[1,2,3].map(lag=>log.at(-lag)??0);
 for(const window of [8,32,128]){const values=log.slice(-window),raw=history.slice(-window);const mean=values.reduce((a,b)=>a+b,0)/(values.length||1);features.push(mean,Math.sqrt(values.reduce((n,v)=>n+(v-mean)**2,0)/(values.length||1)),raw.filter(v=>v>=2).length/(raw.length||1))}
 let streak=0;for(let i=history.length-1;i>=0&&history[i]<1.5&&streak<20;i--)streak++;features.push(streak/20);return features;
}
export function inferResidual(artifact:Artifact,history:readonly number[]):Forecast{
 if(history.length<128||!artifact.enabled||artifact.evaluation.candidate_brier>=artifact.evaluation.baseline_brier)throw new Error('Model is not eligible');
 const features=lagFeatures(history),m=artifact.model;let logits:number[];
 if(m.kind==='ridge-logistic'){
  const x=[1,...features.map((v,i)=>(v-m.mean[i])/m.scale[i])];logits=TARGETS.map((_,j)=>x.reduce((sum,v,i)=>sum+v*m.weights[i][j],0));
 }else{
  logits=[...m.base_logits];for(const stump of m.stumps){const leaf=features[stump.feature]<=stump.threshold?stump.left:stump.right;logits=logits.map((v,i)=>v+leaf[i])}
 }
 let previous=1;
 return{tier:4,determinism_tier:null,confidence:'VALIDATED',evidence:`Frozen ${m.kind}; independent calibration, selection and final holdout.`,curve:TARGETS.map((target,i)=>{const value=1/(1+Math.exp(-Math.max(-25,Math.min(25,logits[i]*m.calibration.slope[i]+m.calibration.intercept[i]))));previous=Math.min(previous,Math.max(1e-7,Math.min(1-1e-7,value)));return{target,probability:previous}})};
}
