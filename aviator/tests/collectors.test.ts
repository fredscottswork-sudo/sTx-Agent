import {describe,it,expect,vi,beforeEach} from 'vitest';
import type {ObservedRound} from '../src/lib/connections/normalize';
import {CollectorAccessError} from '../src/lib/collectors/access';
import {EventEmitter} from 'node:events';
const mock=vi.hoisted(()=>({read:vi.fn(),socket:vi.fn(),listeners:new Map<string,((...args:unknown[])=>void)[]>()}));
vi.mock('../src/lib/connections/network',async()=>{const actual=await vi.importActual<typeof import('../src/lib/connections/network')>('../src/lib/connections/network');return {...actual,publicFetch:mock.read,pinnedLookup:vi.fn(async()=>()=>{})}});
vi.mock('ws',()=>({default:class extends EventEmitter{
 static OPEN=1;readyState=1;
 constructor(...args:unknown[]){super();mock.socket(this,...args);queueMicrotask(()=>this.emit('open'))}
 terminate(){this.readyState=3;queueMicrotask(()=>this.emit('close'))}
 ping(){}send(){}
}}));
import {collectRest,collectWebSocket} from '../src/lib/collectors/runtime';
describe('long-lived collector lifecycle (isolated transports)',()=>{
 beforeEach(()=>vi.clearAllMocks());
 it('REST polls recognizable records and stops cleanly on abort',async()=>{
  const abort=new AbortController(),onConnected=vi.fn(async()=>{}),onBatch=vi.fn(async(_rows:ObservedRound[])=>{abort.abort()});
  mock.read.mockResolvedValue({status:200,text:()=>JSON.stringify({data:[{id:'1',multiplier:2,status:'settled'}]})});
  await collectRest({endpoint:'https://example.com/feed',signal:abort.signal,onConnected,onBatch});
  expect(onConnected).toHaveBeenCalledTimes(1);expect(onBatch.mock.calls[0][0]).toEqual([expect.objectContaining({round_no:'1',crash:2,fairness:'missing-seeds'})]);
 });
 it('REST surfaces authentication failures instead of emitting sample rounds',async()=>{
  mock.read.mockResolvedValue({status:403});const onBatch=vi.fn();await expect(collectRest({endpoint:'https://example.com',signal:new AbortController().signal,onConnected:async()=>{},onBatch})).rejects.toThrow('AUTH_OR_ACCESS_REQUIRED');expect(onBatch).not.toHaveBeenCalled();
 });
 it('REST preserves Retry-After on throttled responses',async()=>{
  mock.read.mockResolvedValue({status:429,headers:{'retry-after':'300'}});const onBatch=vi.fn();
  await expect(collectRest({endpoint:'https://example.com',signal:new AbortController().signal,onConnected:async()=>{},onBatch})).rejects.toMatchObject({status:429,cooldownMs:300000});expect(onBatch).not.toHaveBeenCalled();
 });
 it('WSS handshake access errors preserve cooldowns without reading a body',async()=>{
  const destroy=vi.fn();mock.socket.mockImplementation((socket:EventEmitter)=>{queueMicrotask(()=>socket.emit('unexpected-response',{}, {statusCode:429,headers:{'retry-after':'240'},destroy}))});
  const error=await collectWebSocket({endpoint:'wss://example.com',signal:new AbortController().signal,onBatch:async()=>{},onConnected:async()=>{}}).catch(e=>e);
  expect(error).toBeInstanceOf(CollectorAccessError);expect(error.cooldownMs).toBe(240000);expect(destroy).toHaveBeenCalledTimes(1);
 });
 it('WebSocket uses pinned lookup, no redirects, bounded payloads and abort cleanup',async()=>{
  const abort=new AbortController(),onBatch=vi.fn(async(_rows:ObservedRound[])=>{abort.abort()});
  mock.socket.mockImplementation((socket:EventEmitter)=>{setTimeout(()=>socket.emit('message',Buffer.from('42["round",{"roundId":"1","crashPoint":2}]'),false),5)});
  await collectWebSocket({endpoint:'wss://example.com/rounds',signal:abort.signal,onBatch,onConnected:async()=>{}});
  expect(onBatch).toHaveBeenCalledWith([expect.objectContaining({round_no:'1',crash:2})]);
  expect(mock.socket.mock.calls[0][2]).toMatchObject({followRedirects:false,maxPayload:262144,perMessageDeflate:false,lookup:expect.any(Function)});
 });
 it('WebSocket failures reject for supervised retry',async()=>{
  mock.socket.mockImplementation((socket:EventEmitter)=>{queueMicrotask(()=>socket.emit('error',new Error('untrusted upstream error')))});
  await expect(collectWebSocket({endpoint:'wss://example.com',signal:new AbortController().signal,onBatch:async()=>{},onConnected:async()=>{}})).rejects.toThrow('WEBSOCKET_CONNECTION_FAILED');
 });
});
