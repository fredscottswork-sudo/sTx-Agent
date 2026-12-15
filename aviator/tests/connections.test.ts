import {describe,it,expect,vi} from 'vitest';
import {publicAddress,webUrl,pinnedLookup,type PublicResponse} from '../src/lib/connections/network';
import {extractRounds,decodeFrame,normalizeRound} from '../src/lib/connections/normalize';
import {discoverConnection} from '../src/lib/connections/discovery';
import {retryDelay} from '../src/lib/collectors/runtime';
const response=(url:string,payload:unknown,status=200):PublicResponse=>({url,status,contentType:typeof payload==='string'?'text/html':'application/json',bytes:new Uint8Array(),headers:{},text:()=>typeof payload==='string'?payload:JSON.stringify(payload)});
const round={roundId:'123',crashPoint:'2.15x',timestamp:1700000000};
describe('safe connection transport',()=>{
 it.each(['127.0.0.1','10.1.1.1','169.254.169.254','192.168.1.2','100.64.0.1','0.0.0.0','224.0.0.1','::1','fe80::1','fc00::1','::ffff:127.0.0.1','2001:db8::1'])('rejects reserved address %s',ip=>expect(publicAddress(ip)).toBe(false));
 it.each(['8.8.8.8','1.1.1.1','2606:4700:4700::1111'])('accepts global unicast %s',ip=>expect(publicAddress(ip)).toBe(true));
 it.each(['http://example.com','https://u:p@example.com','https://example.com:444','file:///etc/passwd','https://localhost','https://metadata.internal','https://127.1','https://2130706433','https://example.com?api_key=secret','https://example.com?token=secret'])('rejects unsafe URL %s',url=>expect(()=>webUrl(url)).toThrow());
 it('blocks mixed public/private DNS answers and pins an allowed answer',async()=>{
  const mixed=vi.fn().mockResolvedValue([{address:'8.8.8.8',family:4},{address:'10.0.0.1',family:4}]);await expect(pinnedLookup(new URL('https://example.com'),mixed)).rejects.toThrow('private');
  const resolver=vi.fn().mockResolvedValue([{address:'8.8.8.8',family:4}]);const lookup=await pinnedLookup(new URL('https://example.com'),resolver);
  const cb=vi.fn();lookup('example.com',{},cb);expect(cb).toHaveBeenCalledWith(null,'8.8.8.8',4);expect(resolver).toHaveBeenCalledTimes(1);
  lookup('evil.com',{},cb);expect(cb.mock.calls.at(-1)?.[0]).toBeInstanceOf(Error);
 });
 it('bounds reconnect delays with jitter',()=>{expect(retryDelay(0,()=>.5)).toBe(1500);expect(retryDelay(100,()=>.5)).toBe(60000)});
});
describe('honest normalization',()=>{
 it('recognizes common envelopes but never fabricates fairness seeds',()=>{const [r]=extractRounds({data:{history:[round,round]}});expect(r.crash).toBe(2.15);expect(r.fairness).toBe('missing-seeds');expect(r.verifiedInput).toBeUndefined();expect(r.round_ts).toBe('2023-11-14T22:13:20.000Z');expect(extractRounds({data:[round,round]})).toHaveLength(1)});
 it('requires stable identity, preserves missing timestamps and rejects impossible values',()=>{expect(normalizeRound({multiplier:2})).toBeNull();expect(normalizeRound({id:'1',crash:0})).toBeNull();expect(normalizeRound({id:'1',crash:2})?.round_ts).toBeNull();expect(normalizeRound({id:'1',crash:Infinity})).toBeNull()});
 it('rejects running multiplier ticks but accepts settled events and history',()=>{expect(normalizeRound({id:'r',multiplier:1.12,status:'running'})).toBeNull();expect(decodeFrame('42["tick",{"id":"r","multiplier":1.12}]')).toEqual([]);expect(decodeFrame('42["round_end",{"id":"r","multiplier":1.12}]')).toHaveLength(1);expect(extractRounds({history:[{id:'r',multiplier:2}]})).toHaveLength(1)});
 it('does not confuse complete input with verified input',()=>{const complete={round_no:'1',crash:2,round_ts:'2026-12-15T00:00:00Z',commitment:'a'.repeat(64),server_seed:'fake',client_seeds:['1','2','3']};expect(normalizeRound(complete)?.fairness).toBe('complete');expect(normalizeRound(complete)?.verifiedInput).toBeDefined()});
 it('decodes Socket.IO envelopes and bounds malformed frames',()=>{expect(decodeFrame(`42["round",${JSON.stringify(round)}]`)).toHaveLength(1);expect(decodeFrame('ping')).toEqual([]);expect(decodeFrame('a'.repeat(300000))).toEqual([])});
});
describe('public interface discovery',()=>{
 it('connects direct nested JSON with no extra probes',async()=>{const fetcher=vi.fn(async(url:string)=>response(url,{data:[round]}));const report=await discoverConnection('https://example.com/feed',fetcher);expect(report.status).toBe('ready');expect(report.candidates[0].transport).toBe('rest');expect(fetcher).toHaveBeenCalledTimes(1)});
 it('follows only page-referenced same-site interfaces, no guessed paths',async()=>{
  const fetcher=vi.fn(async(url:string)=>url.endsWith('/rounds')?response(url,{rounds:[round]}):response(url,'<title>Operator</title><script src="/app.js"></script> "/api/rounds" "https://evil.com/history" "http://127.0.0.1/rounds"'));
  const report=await discoverConnection('https://example.com',fetcher);expect(report.status).toBe('ready');expect(fetcher.mock.calls.map(c=>c[0])).toEqual(['https://example.com/','https://example.com/app.js','https://example.com/api/rounds']);
 });
 it('treats shared-hosting private suffixes as separate sites',async()=>{const fetcher=vi.fn(async(url:string)=>response(url,'"https://attacker.github.io/history"'));await discoverConnection('https://legit.github.io',fetcher);expect(fetcher).toHaveBeenCalledTimes(1)});
 it('reports access restrictions without further probes',async()=>{const fetcher=vi.fn(async(url:string)=>response(url,'CAPTCHA',403));expect((await discoverConnection('https://example.com',fetcher)).status).toBe('authentication-required');expect(fetcher).toHaveBeenCalledTimes(1)});
 it('offers browser collection honestly when no recognizable feed is available',async()=>{const report=await discoverConnection('https://example.com',async u=>response(u,'<html>App shell</html>'));expect(report.status).toBe('needs-browser');expect(report.sample).toEqual([]);expect(report.candidates[0].transport).toBe('browser')});
});
