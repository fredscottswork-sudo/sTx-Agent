import {describe,it,expect,vi} from 'vitest';
import {operatorRounds,operatorRuns} from '../src/lib/operators/scope';
import {BETPAWA_MARKETS,betpawaSource,SPRIBE_DEMO_URL} from '../src/lib/operators/betpawa';
import {anonymousObservation} from '../src/lib/operators/anonymous-history';
import {diagnosePostround} from '../src/lib/operators/postround-diagnostics';
import {retryAfterMs,CollectorAccessError,checkAccess} from '../src/lib/collectors/access';
import {discoverConnection} from '../src/lib/connections/discovery';
import {digest,crashFromHash} from '../src/lib/domain/verifier';
describe('supplied betPawa market profiles, not live verification',()=>{
 it.each(BETPAWA_MARKETS)('parameterizes $market without claiming catalogue verification',m=>{const source=betpawaSource(`https://${m.host}${m.path}`);expect(source?.market).toBe(m.market);expect(source?.catalogueEvidence).toBe('user-supplied-unverified');expect(source?.tier3).toBe('informational-only');expect(source?.historyRecipe).toBeNull()});
 it('isolates demo labels and rejects lookalike/credentialed/unsupported origins',()=>{expect(betpawaSource(SPRIBE_DEMO_URL)?.dataset).toBe('betpawa-demo');for(const url of ['https://www.betpawa.ug.evil.com','https://u:p@www.betpawa.ug','http://www.betpawa.ug','https://demo.spribe.io/other','https://www.betpawa.ug/api/rounds'])expect(betpawaSource(url)).toBeNull()});
 it('selects the SPA plan without inventing/calling API paths',async()=>{const read=vi.fn();const report=await discoverConnection('https://www.betpawa.ug/casino/game/3187',read);expect(report.status).toBe('needs-browser');expect(report.sample).toEqual([]);expect(report.candidates[0].evidence).toBe('operator-profile');expect(read).not.toHaveBeenCalled()});
});
describe('anonymous historical chip identity',()=>{
 it('dedupes on normalized full source timestamp and value, always unverified',()=>{const a=anonymousObservation({timestamp:'2026-12-15T12:00:00Z',multiplier:'2.00x'}),b=anonymousObservation({timestamp:'2026-12-15T15:00:00+03:00',multiplier:'2×'});expect(a?.round_no).toBe(b?.round_no);expect(a?.round_no).toMatch(/^dom:[a-f\d]{64}$/);expect(a?.fairness).toBe('missing-seeds');expect(a?.verifiedInput).toBeUndefined();expect(anonymousObservation({timestamp:'2026-12-15T12:00:01Z',multiplier:'2x'})?.round_no).not.toBe(a?.round_no)});
 it.each([{timestamp:'12:00:00',multiplier:'2x'},{timestamp:'2026-12-15T12:00:00',multiplier:'2x'},{timestamp:'invalid',multiplier:'2x'},{timestamp:'2026-12-15T12:00:00Z',multiplier:'0.99x'}])('rejects ambiguous chips %j',chip=>expect(anonymousObservation(chip)).toBeNull());
});
describe('polite access cooldowns',()=>{
 it('handles seconds and HTTP dates with a bounded maximum',()=>{const now=Date.parse('2026-12-15T00:00:00Z');expect(retryAfterMs('120',now)).toBe(120000);expect(retryAfterMs('Tue, 15 Dec 2026 00:10:00 GMT',now)).toBe(600000);expect(retryAfterMs('invalid',now)).toBeNull();expect(retryAfterMs('999999999999',now)).toBe(604800000)});
 it('backs off for 429 and access restrictions without claiming a bot verdict',()=>{expect(new CollectorAccessError(429,'180').cooldownMs).toBe(180000);expect(new CollectorAccessError(403).cooldownMs).toBe(1800000);expect(()=>checkAccess(403,{})).toThrow('AUTH_OR_ACCESS_REQUIRED');expect(()=>checkAccess(200,{})).not.toThrow()});
});
async function row(seed:string,round_no:string){const clients=['client-a','client-b','client-c'] as [string,string,string];const hash=await digest('SHA-512',seed+clients.join(''));return{dataset:'betpawa-demo',round_no,round_ts:`2026-12-15T00:00:0${round_no}Z`,ended_at:`2026-12-15T00:00:0${round_no}Z`,revealed_at:'2026-12-15T00:01:00Z',captured_at:'2026-12-15T00:02:00Z',server_seed:seed,client_seeds:clients,crash:crashFromHash(hash),commitment:await digest('SHA-256',seed),combined_sha512:hash}}
describe('post-round diagnostics on synthetic unit inputs only',()=>{
 it('reports missing source data rather than a negative research finding',async()=>{const report=await diagnosePostround({dataset:'betpawa-demo',rounds:[]});expect(report.A.status).toBe('NOT_TESTED');expect(report.B.reused_server_seed_occurrences).toBeNull();expect(report.C.effective_seed_entropy_bits).toBeNull();expect(report.D.requests_sent).toBe(0)});
 it('detects reuse and hash links without exposing seeds or activating predictions',async()=>{
  const seed='a'.repeat(40),next=await digest('SHA-256',seed);const report=await diagnosePostround({dataset:'betpawa-demo',rounds:[await row(seed,'1'),await row(next,'2'),await row(seed,'3')]});
  expect(report.B.verified_rounds).toBe(3);expect(report.B.reused_server_seed_occurrences).toBe(1);expect(report.B.sha256_seed_n_equals_seed_next).toBe(1);expect(report.B.sha256_seed_next_equals_seed_n).toBe(1);expect(report.activation).toBe('NONE');expect(report.A.deterministic).toBe(false);expect(JSON.stringify(report)).not.toContain(seed);expect(JSON.stringify(report)).not.toContain(next);
 });
 it('quarantines a claimed combined hash mismatch and rejects mixed datasets',async()=>{const r=await row('test-seed','1');const report=await diagnosePostround({dataset:'betpawa-demo',rounds:[{...r,combined_sha512:'0'.repeat(128)}]});expect(report.coverage.verified).toBe(0);expect(report.coverage.combined_sha512_mismatches).toBe(1);await expect(diagnosePostround({dataset:'betpawa-live-ug',rounds:[r]})).rejects.toThrow('Mixed')});
 it('refuses early-reveal chronology as evidence for offline settled diagnostics',async()=>{const r=await row('test-seed','1');const report=await diagnosePostround({dataset:'betpawa-demo',rounds:[{...r,revealed_at:'2026-12-14T00:00:00Z'}]});expect(report.coverage.invalid_chronology).toBe(1);expect(report.coverage.verified).toBe(0);expect(report.A.status).toBe('NOT_TESTED')});
});

describe('demo/live numerical isolation',()=>{
 it('scopes the ledger and reports to exactly one operator, never a pooled fallback',()=>{
  const rows=[{operator_id:'demo',crash:100},{operator_id:'ug',crash:1.01},{operator_id:'ng',crash:2}];expect(operatorRounds(rows,'ug')).toEqual([rows[1]]);expect(operatorRounds(rows,undefined)).toEqual([]);
  const runs=[{config:{operator_id:'demo'},results:[100]},{config:{operator_id:'ug'},results:[-1]},{config:null}];expect(operatorRuns(runs,'ug')).toEqual([runs[1]]);expect(operatorRuns(runs,undefined)).toEqual([]);
 });
});
