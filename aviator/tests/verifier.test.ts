import {describe,it,expect} from 'vitest';
import {crashFromHash,digest,verifyRound,detectVariant} from '../src/lib/domain/verifier';
import {baseline,stake,deterministic,tier4Gate,clientSeedConditioning} from '../src/lib/domain/engine';
import {analyzeSeeds} from '../src/lib/domain/commitments';
describe('exact verifier',()=>{
  it('published 52-bit prefix = 16.53x',()=>expect(crashFromHash('f0fbffc79944c'+'0'.repeat(115))).toBe(16.53));
  it('floors both variants to 1.00x',()=>{expect(crashFromHash('0'.repeat(128))).toBe(1);expect(crashFromHash('0'.repeat(128),'studio')).toBe(1)});
  it('uses exact integer arithmetic at maximum h',()=>expect(crashFromHash('f'.repeat(128))).toBe(Number(97n*(1n<<52n))/100));
  it('rejects invalid hashes',()=>{for(const h of ['f0fbffc79944c','g'.repeat(128),''])expect(()=>crashFromHash(h)).toThrow()});
  it('known SHA-256 and SHA-512 vectors',async()=>{
    expect(await digest('SHA-256','abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await digest('SHA-512','abc')).toBe('ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f');
  });
  it('concatenates without separator or nonce, checks commitment',async()=>{
    const seeds={server:'a',clients:['b','c',''] as const};const c=await digest('SHA-256','a');
    const crash=crashFromHash(await digest('SHA-512','abc'));
    expect((await verifyRound(seeds,c,crash,'spribe')).verified).toBe(true);
    expect((await verifyRound(seeds,'0'.repeat(64),crash,'spribe')).mismatch).toBe(true);
    expect((await verifyRound(seeds,c,crash+0.01,'spribe')).mismatch).toBe(true);
  });
  it('studio reverses seed order and uses 96',async()=>{
    const seeds={server:'abc',clients:['d','e','f'] as const};const c=await digest('SHA-256','abc');
    const crash=crashFromHash(await digest('SHA-512','defabc'),'studio');
    expect((await verifyRound(seeds,c,crash,'studio')).verified).toBe(true);
    expect(await detectVariant(seeds,c,crash)).toBe('studio');
  });
});
describe('forecast and risk',()=>{
  it('always emits the full monotonic curve',()=>{const f=baseline([1,2,10]);expect(f.curve).toHaveLength(10);expect(f.curve.every((p,i)=>i===0||p.probability<=f.curve[i-1].probability)).toBe(true)});
  it('baseline is uninformative even after a lucky sample',()=>{const f=baseline(Array(10000).fill(100));expect(stake('1',f,'aggressive').skip).toBe(true)});
  it('retains exact 3% edge without double charging',()=>expect(baseline().curve.find(p=>p.target===2)?.probability).toBe(.485));
  it('caps deterministic Kelly to risk limits',()=>{const c=stake('r',deterministic(2,'verified pre-round seed'),'conservative');expect(c.skip).toBe(false);expect(c.stake_fraction).toBe(.01)});
  it('client seeds alone do not create an edge',()=>expect(stake('r',clientSeedConditioning(),'balanced').skip).toBe(true));
  it('fails closed on invalid curves',()=>expect(()=>stake('r',{tier:1,confidence:'DETERMINISTIC',curve:[]},'balanced')).toThrow());
  it('gates tier 4 by sample count and strict improvement',()=>{expect(tier4Gate(24999,5000,.1,.2).enabled).toBe(false);expect(tier4Gate(25000,5000,.2,.2).enabled).toBe(false);expect(tier4Gate(25000,5000,.1,.2).enabled).toBe(true)});
  it('detects chain evidence without promising future outcomes',async()=>{
    const seed='a'.repeat(32),next=await digest('SHA-256',seed);
    const rows=await Promise.all([seed,next,seed].map(async seed=>({seed,commitment:await digest('SHA-256',seed),revealedAt:5,roundStartedAt:10,commitmentPublishedAt:1})));
    const alerts=await analyzeSeeds(rows);expect(alerts.find(x=>x.kind==='FORWARD_HASH_CHAIN')?.deterministic).toBe(false);expect(alerts.some(x=>x.kind==='SEED_REUSE')).toBe(true);
  });
});
it('flat stakes are absolute units and fraction stakes scale with balance',()=>{
 const f=deterministic(2,'verified input');expect(stake('r',f,'aggressive','flat',10,2000).stake_fraction).toBe(.005);expect(stake('r',f,'aggressive','fixed-fraction',.02,2000).stake_fraction).toBe(.02);
});
it('zero bankroll emits SKIP and cashout grids are respected',()=>{
 const f=deterministic(2,'verified input');expect(stake('r',f,'balanced','kelly',.01,0).skip).toBe(true);expect(stake('r',f,'balanced','kelly',.01,1000,[1.5]).cashout).toBe(1.5);
});
it('a Tier 4 baseline label cannot authorize a model',()=>expect(stake('r',{...deterministic(2,'test'),tier:4,confidence:'BASELINE'},'balanced').skip).toBe(true));
