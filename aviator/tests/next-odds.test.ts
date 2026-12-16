import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {OddsOutcome} from '../src/components/next-odds';
import {describe,it,expect,vi,beforeEach} from 'vitest';
import {baseline} from '../src/lib/domain/engine';
import {nextOddsSchema,usableNextOdds,oddsPercent} from '../src/lib/models/next-odds';
const operator='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',now=Date.parse('2026-12-15T12:00:00Z');
const fixture=()=>nextOddsSchema.parse({operator_id:operator,generated_at:new Date(now).toISOString(),based_on:{round_no:'source-round-42',round_ts:new Date(now-5000).toISOString()},forecast:baseline()});
describe('one combined next-round odds snapshot',()=>{
 it('accepts all ten probabilities only for the same fresh casino and latest completed round',()=>{const snapshot=fixture();expect(usableNextOdds(snapshot,operator,'source-round-42',true,now,now)).toBe(true);expect(snapshot.forecast.curve).toHaveLength(10);expect(snapshot.forecast.curve.find(p=>p.target===2)?.probability).toBe(.485)});
 it('hides other casinos, an advanced round, disconnected feed or stopped session',()=>{for(const [id,round,live] of [[other,'source-round-42',true], [operator,'source-round-43',true], [operator,'source-round-42',false]] as const)expect(usableNextOdds(fixture(),id,round,live,now,now)).toBe(false);expect(usableNextOdds(null,operator,'source-round-42',true,now,now)).toBe(false)});
 it('expires both the response and verified history and rejects missing provenance',()=>{const snapshot=fixture();expect(usableNextOdds(snapshot,operator,'source-round-42',true,now,now+30001)).toBe(false);expect(usableNextOdds(snapshot,operator,'source-round-42',true,now-30001,now)).toBe(false);snapshot.based_on=null;expect(usableNextOdds(snapshot,operator,'source-round-42',true,now,now)).toBe(false);const old=fixture();old.based_on!.round_ts=new Date(now-120001).toISOString();expect(usableNextOdds(old,operator,'source-round-42',true,now,now)).toBe(false)});
 it('rejects malformed, nonmonotonic, partial, mislabeled and future forecasts',()=>{const snapshot=fixture();for(const forecast of [{...snapshot.forecast,tier:4},{...snapshot.forecast,confidence:'VALIDATED'},{...snapshot.forecast,curve:snapshot.forecast.curve.slice(1)},{...snapshot.forecast,curve:snapshot.forecast.curve.map((p,i)=>i===1?{...p,probability:1}:p)}])expect(nextOddsSchema.safeParse({...snapshot,forecast}).success).toBe(false);snapshot.generated_at=new Date(now+61000).toISOString();expect(usableNextOdds(snapshot,operator,'source-round-42',true,now,now)).toBe(false)});
 it('keeps low but nonzero odds distinguishable from zero',()=>{expect(oddsPercent(.485)).toBe('48.5%');expect(oddsPercent(.00001)).toBe('<0.1%');expect(oddsPercent(0)).toBe('0.0%')});
});
const mock=vi.hoisted(()=>({serverDb:vi.fn()}));
vi.mock('../src/lib/supabase/server',()=>({serverDb:mock.serverDb}));
import {GET} from '../src/app/api/models/forecast/route';
describe('forecast source receipt',()=>{
 beforeEach(()=>vi.resetAllMocks());
 function database(rounds:unknown[]){const from=vi.fn((table:string)=>{const query={select:vi.fn(()=>query),eq:vi.fn(()=>query),order:vi.fn(()=>query),limit:vi.fn(async()=>({data:table==='rounds'?rounds:[],error:null})),single:vi.fn(async()=>({data:{id:operator,tenant_id:other,variant:'spribe'}}))};return query});mock.serverDb.mockResolvedValue({from});return from}
 it('binds baseline responses to the selected operator and verified-round receipt without AI',async()=>{const round={round_no:'source-round-42',round_ts:new Date().toISOString(),crash_verified:2};const from=database([round]);const response=await GET(new Request(`https://app.example/api/models/forecast?operator=${operator}`)),body=nextOddsSchema.parse(await response.json());expect(body.operator_id).toBe(operator);expect(body.based_on).toEqual({round_no:round.round_no,round_ts:round.round_ts});expect(body.forecast.confidence).toBe('BASELINE');expect(from.mock.calls.map(c=>c[0])).toEqual(['operators','rounds','models']);expect(response.headers.get('cache-control')).toBe('no-store')});
 it('never fabricates a round receipt for an empty ledger',async()=>{database([]);const response=await GET(new Request(`https://app.example/api/models/forecast?operator=${operator}`));expect(nextOddsSchema.parse(await response.json()).based_on).toBeNull()});
 it('rejects a malformed casino selector',async()=>{const from=database([]);expect((await GET(new Request('https://app.example/api/models/forecast?operator=not-a-casino'))).status).toBe(400);expect(from).not.toHaveBeenCalled()});
});

describe('combined odds presentation (synthetic contract, not a live casino receipt)',()=>{
 it('puts casino, selected probability, full curve and conservative outcome on one card',()=>{const html=renderToStaticMarkup(createElement(OddsOutcome,{casino:'Synthetic casino',target:2,snapshot:fixture()}));expect(html).toContain('Synthetic casino');expect(html).toContain('48.5%');expect(html).toContain('PROVISIONAL · BASELINE ONLY');expect(html).toContain('SKIP · Stake 0');expect(html.match(/or higher<\/span>/g)).toHaveLength(10);expect(html).toContain('not an exact crash result');expect(html).not.toContain('Brier')});
 it('labels a gated model as probability validation, never an exact next multiplier',()=>{const snapshot=fixture();snapshot.forecast={...snapshot.forecast,tier:4,confidence:'VALIDATED'};const html=renderToStaticMarkup(createElement(OddsOutcome,{casino:'Synthetic casino',target:5,snapshot}));expect(html).toContain('VALIDATED PROBABILITIES');expect(html).toContain('19.4%');expect(html).toContain('SKIP · Stake 0');expect(html).toContain('AI is off')});
});
