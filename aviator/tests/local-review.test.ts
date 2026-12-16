import {describe,it,expect} from 'vitest';
import {reviewCapture,REVIEW_MAX_BYTES} from '../src/lib/ingestion/local-review';
import {digest,crashFromHash} from '../src/lib/domain/verifier';
import {isFreshTimestamp} from '../src/lib/models/freshness';
async function fixture(){const server_seed='LOCAL_FIXTURE_ONLY',client_seeds=['a','b','c'];return{round_no:'fixture',server_seed,client_seeds,commitment:await digest('SHA-256',server_seed),crash:crashFromHash(await digest('SHA-512',server_seed+client_seeds.join(''))),round_ts:'2026-12-15T00:00:00Z'}}
describe('local completed-round review',()=>{
 it('keeps observations out of verified sample summaries',async()=>{const r=await reviewCapture(JSON.stringify([{round_no:'obs',crash:2}]),'auto');expect(r.counts.observed).toBe(1);expect(r.curve.every(p=>p.total===0&&p.observed===null)).toBe(true);expect(r.live_eligible).toBe(false);expect(r.skip).toBe(true)});
 it('checks complete seeds and reports descriptive intervals without exporting seeds',async()=>{const row=await fixture(),r=await reviewCapture(JSON.stringify([row]),'spribe');expect(r.counts.verified).toBe(1);expect(r.rows[0].computed).toBe(row.crash);expect(r.curve.every(p=>p.lower!==null&&p.upper!==null&&p.lower<=p.upper)).toBe(true);expect(JSON.stringify(r)).not.toContain(row.server_seed);expect(JSON.stringify(r)).not.toContain(row.commitment)});
 it('quarantines an incorrect claimed outcome or commitment',async()=>{const row=await fixture();for(const change of [{crash:row.crash+.001},{commitment:'0'.repeat(64)}]){const r=await reviewCapture(JSON.stringify([{...row,...change}]),'spribe');expect(r.counts.quarantined).toBe(1);expect(r.counts.verified).toBe(0)}});
 it('retains incomplete fairness evidence as unresolved, not verified',async()=>{const r=await reviewCapture(JSON.stringify([{round_no:'partial',crash:2,server_seed:'partial'}]),'auto');expect(r.counts.unresolved).toBe(1);expect(r.counts.verified).toBe(0)});
 it('requires a real timestamp for verification',async()=>{const row=await fixture();const r=await reviewCapture(JSON.stringify([{...row,round_ts:null}]),'auto');expect(r.counts.unresolved).toBe(1)});
 it('rejects duplicates rather than inflating the sample',async()=>{await expect(reviewCapture(JSON.stringify([{round_no:'dup',crash:2},{round_no:'dup',crash:3}]),'auto')).rejects.toThrow('Duplicate')});
 it('bounds files, rejects foreign fields and malformed input',async()=>{for(const s of ['x','[]','x'.repeat(REVIEW_MAX_BYTES+1),JSON.stringify([{round_no:'x',crash:2,cookie:'DO_NOT_ACCEPT'}]),JSON.stringify(Array.from({length:501},(_,i)=>({round_no:String(i),crash:2})))])await expect(reviewCapture(s,'auto')).rejects.toThrow()});
});
describe('forecast evidence freshness',()=>{
 it('rejects invalid, absent, stale and future evidence',()=>{for(const value of [null,undefined,'bad',0,1060001])expect(isFreshTimestamp(value,120000,1000000)).toBe(false);expect(isFreshTimestamp(999999,120000,1000000)).toBe(true)});
 it('expires a cached browser forecast and disallows clock regression',()=>{expect(isFreshTimestamp(900000,30000,1000000,0)).toBe(false);expect(isFreshTimestamp(1000001,30000,1000000,0)).toBe(false);expect(isFreshTimestamp(999000,30000,1000000,0)).toBe(true)});
});
