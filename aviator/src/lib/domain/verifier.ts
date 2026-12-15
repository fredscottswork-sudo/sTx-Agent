/** Exact UTF-8 seed concatenation. No separators, nonce, or hash steering. */
export type Variant = 'spribe' | 'studio';
export type Seeds = { server: string; clients: readonly [string, string, string] };
const E = 1n << 52n;
export function crashFromHash(hash: string, variant: Variant = 'spribe'): number {
  if (!/^[a-f\d]{128}$/i.test(hash)) throw new Error('SHA-512 must contain 128 hex characters');
  const h = BigInt(`0x${hash.slice(0, 13)}`);
  // Integer division avoids floating-point errors at cent boundaries.
  const cents = (BigInt(variant === 'spribe' ? 97 : 96) * E) / (E - h);
  return Number(cents < 100n ? 100n : cents) / 100;
}
export async function digest(algorithm: 'SHA-256' | 'SHA-512', input: string): Promise<string> {
  const bytes = await crypto.subtle.digest(algorithm, new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
}
export async function verifyRound(seeds: Seeds, commitment: string, claimed: number, variant: Variant) {
  if (!/^[a-f\d]{64}$/i.test(commitment) || !Number.isFinite(claimed) || claimed < 1)
    throw new Error('Invalid commitment or crash');
  const input = variant === 'spribe' ? seeds.server + seeds.clients.join('') : seeds.clients.join('') + seeds.server;
  const [hash, actualCommitment] = await Promise.all([digest('SHA-512', input), digest('SHA-256', seeds.server)]);
  const crash = crashFromHash(hash, variant);
  const commitmentMatches = actualCommitment === commitment.toLowerCase();
  const verified = commitmentMatches && Math.round(claimed * 100) === Math.round(crash * 100);
  return { hash, crash, commitmentMatches, verified, mismatch: !verified };
}
export async function detectVariant(seeds: Seeds, commitment: string, claimed: number): Promise<Variant | null> {
  const matches = await Promise.all((['spribe','studio'] as const).map(async variant => ({variant, result: await verifyRound(seeds,commitment,claimed,variant)})));
  const valid = matches.filter(x => x.result.verified);
  // Floor cases are ambiguous: never guess an operator's variant from one round.
  return valid.length === 1 ? valid[0].variant : null;
}
