export const TARGETS = [1.05, 1.1, 1.2, 1.5, 2, 3, 5, 10, 25, 100] as const;
export type CurvePoint = { target: number; probability: number };
export type DeterminismTier='D1'|'D2'|'D3'|'D4'|'D5'|'D6'|'D7'|'D8'|'S';
export type Forecast = { determinism_tier?:DeterminismTier|null; exact_multiplier?:number; numeric_confidence?:number; scope?:'authorized-fixture'; live_eligible?:boolean; tier: 0 | 1 | 2 | 3 | 4; curve: CurvePoint[]; confidence: 'BASELINE' | 'PROVISIONAL' | 'DETERMINISTIC' | 'VALIDATED'; evidence?: string };
export type Risk = 'conservative' | 'balanced' | 'aggressive';
export function baseline(history: readonly number[] = [], retention = 0.97): Forecast {
  if (history.some(x => !Number.isFinite(x) || x < 1)) throw new Error('Invalid history');
  if(!Number.isFinite(retention)||retention<=0||retention>1)throw new Error('Invalid retention');
  return {tier:0,confidence:'BASELINE',determinism_tier:null,evidence:'Theoretical probability forecast. Empirical adjustment DISABLED: no independent chronological Brier improvement is registered.',curve:TARGETS.map(target=>({target,probability:retention/target}))};
}
/** Candidate only: calibration must be evaluated chronologically before deployment. */
export function smoothedCandidate(history:readonly number[],retention=.97):Forecast{
 baseline(history,retention);const prior=1000;
 return{tier:0,confidence:'PROVISIONAL',determinism_tier:null,curve:TARGETS.map(target=>({target,probability:(history.filter(x=>x>=target).length+prior*retention/target)/(history.length+prior)}))};
}

export function deterministic(crash: number, evidence: string): Forecast {
  if (!Number.isFinite(crash) || crash < 1 || !evidence) throw new Error('Missing deterministic evidence');
  return {tier:1,determinism_tier:null,confidence:'DETERMINISTIC',evidence,curve:TARGETS.map(target=>({target,probability:crash >= target ? 1 : 0}))};
}
export function clientSeedConditioning(): Forecast {
  // A known client prefix cannot narrow SHA-512's distribution when the server
  // seed is modeled as uniform and unknown. This code has no measured operator-specific conditioning improvement.
  return {...baseline(),tier:3,confidence:'PROVISIONAL',evidence:'Known client seeds; server entropy unknown. No demonstrated edge.'};
}
export type Call = Forecast & {round_id: string; cashout: number | null; stake_fraction: number; skip: boolean; reason: string};
export function stake(round_id: string, forecast: Forecast, risk: Risk, sizing: 'flat' | 'fixed-fraction' | 'kelly' = 'kelly', requested = sizing === 'flat' ? 10 : 0.01, balance = 1000, allowedTargets?: readonly number[]): Call {
  const cap = {conservative:0.01,balanced:0.025,aggressive:0.05}[risk];
  if (!Number.isFinite(requested) || requested < 0 || !Number.isFinite(balance) || balance < 0) throw new Error('Invalid stake fraction');
  if (forecast.curve.length !== TARGETS.length || forecast.curve.some((p,i) => p.target !== TARGETS[i] || !Number.isFinite(p.probability) || p.probability < 0 || p.probability > 1 || (i > 0 && p.probability > forecast.curve[i-1].probability))) throw new Error('Invalid survival curve');
  // x*p - 1 is net EV; do not subtract the 3% twice (already in the curve).
  const eligible = forecast.curve.filter(p => !allowedTargets || allowedTargets.includes(p.target));
  if (!eligible.length) throw new Error('No configured cashout target exists in the survival curve');
  const best = eligible.sort((a,b)=>(b.target*b.probability-1)-(a.target*a.probability-1))[0];
  const proven = forecast.live_eligible!==false && (forecast.confidence === 'DETERMINISTIC' || (forecast.tier === 4 && forecast.confidence === 'VALIDATED'));
  const positive = best.target * best.probability > 1;
  const skip = !proven || !positive || balance === 0;
  const kelly = Math.max(0,(best.target*best.probability-1)/(best.target-1))/4;
  const fraction = skip ? 0 : Math.min(cap,sizing === 'kelly' ? kelly : sizing === 'flat' ? requested / (balance || 1) : requested);
  return {...forecast,round_id,cashout:skip ? null : best.target,stake_fraction:fraction,skip:skip || fraction === 0,reason:forecast.live_eligible===false?'SKIP · Offline fixture is not live evidence':balance === 0 ? 'SKIP · No available bankroll' : skip ? 'SKIP · No validated positive edge' : 'Positive edge within risk cap'};
}
export function tier4Gate(verified: number, outOfSample: number, brier: number, baselineBrier: number) {
  const enabled = verified >= 25000 && outOfSample >= 5000 && Number.isFinite(brier) && Number.isFinite(baselineBrier) && brier >= 0 && brier < baselineBrier;
  return {enabled,reason:enabled ? 'Walk-forward Brier improvement demonstrated' : 'DISABLED · Requires 25,000 verified rounds, 5,000 OOS and Brier improvement'};
}
