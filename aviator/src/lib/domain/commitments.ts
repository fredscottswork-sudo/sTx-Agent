import { digest } from './verifier';
export type SeedObservation = {seed: string; revealedAt: number; roundStartedAt: number; commitmentPublishedAt: number; commitment: string};
export async function analyzeSeeds(observations: readonly SeedObservation[]) {
  const alerts: {kind:string; index:number; deterministic:boolean}[] = [];
  const seen = new Set<string>();
  for (const [index,row] of observations.entries()) {
    const valid = await digest('SHA-256',row.seed) === row.commitment.toLowerCase();
    if (!valid) { alerts.push({kind:'COMMITMENT_MISMATCH',index,deterministic:false}); continue; }
    if (row.revealedAt < row.roundStartedAt && row.commitmentPublishedAt < row.revealedAt)
      alerts.push({kind:'EARLY_REVEAL',index,deterministic:false}); // Full client inputs and trusted timing still required.
    if (index > 0 && row.seed === await digest('SHA-256',observations[index-1].seed))
      alerts.push({kind:'FORWARD_HASH_CHAIN',index,deterministic:false});
    // Chain detection is evidence, not proof of the NEXT round's seed or client seeds.
    if (seen.has(row.seed)) alerts.push({kind:'SEED_REUSE',index,deterministic:false});
    if (row.seed.length < 32) alerts.push({kind:'SHORT_SEED',index,deterministic:false});
    seen.add(row.seed);
  }
  return alerts;
}
