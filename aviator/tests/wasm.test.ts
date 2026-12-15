import {readFileSync} from 'node:fs';
import {beforeAll,it,expect} from 'vitest';
import {initSync,crash,commitment,recover_integer_seed,verify} from '../public/wasm/aviator_verifier.js';
import {digest,crashFromHash} from '../src/lib/domain/verifier';
beforeAll(()=>{initSync({module:readFileSync(new URL('../public/wasm/aviator_verifier_bg.wasm',import.meta.url))})});
it('compiled Rust WASM matches 200 independent seed vectors for each variant',async()=>{
 for(let i=0;i<200;i++)for(const studio of [false,true]){
  const server=`server_${i}_🛫`,clients=[`client_${i}`,'second','third'];
  const input=studio?clients.join('')+server:server+clients.join('');
  const expected=crashFromHash(await digest('SHA-512',input),studio?'studio':'spribe');
  expect(crash(server,...clients as [string,string,string],studio)).toBe(expected);
  expect(commitment(server)).toBe(await digest('SHA-256',server));
  expect(verify(server,...clients as [string,string,string],commitment(server),expected,studio)).toBe(true);
 }
});
it('compiled bounded recovery validates commitment and enforces maximum search space',()=>{
 expect(recover_integer_seed(commitment('42'),0,100)).toBe('42');expect(recover_integer_seed(commitment('200'),0,100)).toBe('');expect(()=>recover_integer_seed(commitment('42'),0,1000001)).toThrow('unbounded');
});
it('Edge ABI bridge matches generated wasm-bindgen bindings',async()=>{
 const {instantiateVerifier}=await import('../src/lib/domain/wasm-kernel');
 const edge=instantiateVerifier(readFileSync(new URL('../public/wasm/aviator_verifier_bg.wasm',import.meta.url)));
 for(let i=0;i<100;i++)for(const studio of [false,true]){
  const server=`edge_${i}_🛫`;expect(edge.crash(server,'a','b','c',studio)).toBe(crash(server,'a','b','c',studio));expect(edge.commitment(server)).toBe(commitment(server));
 }
});
