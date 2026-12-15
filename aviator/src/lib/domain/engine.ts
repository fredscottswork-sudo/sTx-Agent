export const TARGETS = [1.05, 1.1, 1.2, 1.5, 2, 3, 5, 10, 25, 100] as const;
export type CurvePoint = { target: number; probability: number };
export type Forecast = { tier: 0 | 1 | 2 | 3 | 4; curve: CurvePoint[]; confidence: 'BASELINE' | 'PROVISIONAL' | 'DETERMINISTIC' | 'VALIDATED'; evidence?: string };
export type Risk = 'conservative' | 'balanced' | 'aggressive';
export function baseline(history: readonly number[] = [], retention = 0.97): Forecast {
  if (history.some(x => !Number.isFinite(x) || x < 1)) throw new Error('Invalid history');
  // Dirichlet prior on disjoint crash bins; cumulative posterior is monotonic.
  // Pure sequence statistics carry no next-round edge. Any claimed improvement
  // over 0.97/x must demonstrate lower Brier score on held-out walk-forward data.
  const prior = 1000;
  return {tier:0,confidence:'BASELINE',curve: TARGETS.map(target => ({target,
    probability: (history.filter(x => x >= target).length + prior * retention / target) / (history.length + prior)
  }))};
}
export function deterministic(crash: number, evidence: string): Forecast {
  if (!Number.isFinite(crash) || crash < 1 || !evidence) throw new Error('Missing deterministic evidence');
  return {tier:1,confidence:'DETERMINISTIC',evidence,curve:TARGETS.map(target=>({target,probability:crash >= target ? 1 : 0}))};
}
export function clientSeedConditioning(): Forecast {
  // A known client prefix cannot narrow SHA-512's distribution when the server
  // seed is uniformly unknown. Seat 1–3 is not an edge. No manufactured Monte Carlo signal.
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
  const proven = forecast.confidence === 'DETERMINISTIC' || (forecast.tier === 4 && forecast.confidence === 'VALIDATED');
  const positive = best.target * best.probability > 1;
  const skip = !proven || !positive || balance === 0;
  const kelly = Math.max(0,(best.target*best.probability-1)/(best.target-1))/4;
  const fraction = skip ? 0 : Math.min(cap,sizing === 'kelly' ? kelly : sizing === 'flat' ? requested / (balance || 1) : requested);
  return {...forecast,round_id,cashout:skip ? null : best.target,stake_fraction:fraction,skip:skip || fraction === 0,reason:balance === 0 ? 'SKIP · No available bankroll' : skip ? 'SKIP · No validated positive edge' : 'Positive edge within risk cap'};
}
export function tier4Gate(verified: number, outOfSample: number, brier: number, baselineBrier: number) {
  const enabled = verified >= 25000 && outOfSample >= 5000 && Number.isFinite(brier) && Number.isFinite(baselineBrier) && brier >= 0 && brier < baselineBrier;
  return {enabled,reason:enabled ? 'Walk-forward Brier improvement demonstrated' : 'DISABLED · Requires 25,000 verified rounds, 5,000 OOS and Brier improvement'};
}
