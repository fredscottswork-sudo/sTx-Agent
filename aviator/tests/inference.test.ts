import {describe,it,expect} from 'vitest';
import fixture from './fixtures/synthetic-inference.json';
import {artifactSchema,inferResidual,lagFeatures} from '../src/lib/models/inference';
import {TARGETS} from '../src/lib/domain/engine';
describe('Python / TypeScript model parity (synthetic unit fixtures only)',()=>{
 for(const test of fixture.cases)it(`${test.model.kind} matches calibrated Python inference`,()=>{
  const artifact=artifactSchema.parse({version:1,feature_version:'lagged-log-survival-v1',targets:TARGETS,enabled:true,operator_id:'11111111-1111-4111-8111-111111111111',tenant_id:'22222222-2222-4222-8222-222222222222',variant:'spribe',git_sha:'a'.repeat(40),trained_through:'2026-01-01T00:00:00Z',evaluated_through:'2026-02-01T00:00:00Z',model:test.model,evaluation:{enabled:true,verified_rounds:25000,oos_rounds:5000,improvement_lower_95:.002,candidate_brier:.1,baseline_brier:.2}});
  const features=lagFeatures(test.history);features.forEach((v,i)=>expect(v).toBeCloseTo(test.features[i],11));
  const forecast=inferResidual(artifact,test.history);expect(forecast.curve.map(p=>p.target)).toEqual(TARGETS);forecast.curve.forEach((p,i)=>expect(p.probability).toBeCloseTo(test.curve[i],11));
  expect(()=>inferResidual(artifact,[])).toThrow('eligible');
  expect(()=>inferResidual({...artifact,evaluation:{...artifact.evaluation,candidate_brier:.3}},test.history)).toThrow('eligible');
 });
 it('rejects unknown artifact versions and malformed eligibility evidence',()=>{expect(artifactSchema.safeParse({version:2,enabled:true}).success).toBe(false)});
});
