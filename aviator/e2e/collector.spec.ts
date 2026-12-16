import {test,expect,chromium} from '@playwright/test';
import {installHistoryObserver,anonymousObservation,type AnonymousChip} from '../src/lib/operators/anonymous-history';
import {collectBrowser} from '../src/lib/collectors/runtime';
import type {PublicResponse} from '../src/lib/connections/network';
import type {ObservedRound} from '../src/lib/connections/normalize';
test('isolated browser collector observes public JSON/DOM and blocks writes/private egress',async()=>{
 const previous=process.env.CHROMIUM_EXECUTABLE_PATH;process.env.CHROMIUM_EXECUTABLE_PATH=previous??chromium.executablePath();
 const abort=new AbortController(),requests:string[]=[],rows:ObservedRound[]=[];let connected=false;
 const timer=setTimeout(()=>abort.abort(),15000);
 const read=async(url:string):Promise<PublicResponse>=>{
  requests.push(url);const api=url.endsWith('/api/rounds');
  const text=api?JSON.stringify({history:[{roundId:'fixture-json',multiplier:2.15}]}):`<!doctype html><html><body><div data-round-id="fixture-dom" data-crash-point="3.5"></div><script>
   fetch('/api/rounds');fetch('/place-bet',{method:'POST'}).catch(()=>{});fetch('http://169.254.169.254/latest/meta-data').catch(()=>{});
  </script></body></html>`;
  return{url,status:200,headers:{},contentType:api?'application/json':'text/html',bytes:new TextEncoder().encode(text),text:()=>text};
 };
 try{
  await collectBrowser({endpoint:'https://example.com/game',signal:abort.signal,read,onConnected:async()=>{connected=true},onBatch:async batch=>{rows.push(...batch);if(rows.some(r=>r.round_no==='fixture-json')&&rows.some(r=>r.round_no==='fixture-dom'))abort.abort()}});
  expect(connected).toBe(true);expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({round_no:'fixture-json',crash:2.15,fairness:'missing-seeds'}),expect.objectContaining({round_no:'fixture-dom',crash:3.5,fairness:'missing-seeds'})]));
  expect(requests).toContain('https://example.com/api/rounds');expect(requests.every(url=>!url.includes('169.254')&&!url.includes('place-bet'))).toBe(true);
 }finally{clearTimeout(timer);if(previous)process.env.CHROMIUM_EXECUTABLE_PATH=previous;else delete process.env.CHROMIUM_EXECUTABLE_PATH}
});

test('history MutationObserver emits only scoped timestamped anonymous chips',async({page})=>{
 await page.goto('/operators');
 await page.evaluate(()=>{const root=document.createElement('section');root.id='fixture-settled-history';document.body.appendChild(root)});
 await page.evaluate(installHistoryObserver,{root:'#fixture-settled-history',chip:'.fixture-chip',multiplier:'.value',timestamp:'time'});
 await page.evaluate(()=>{
  document.querySelector('#fixture-settled-history')!.innerHTML='<div class="fixture-chip"><span class="value">2.15x</span><span class="player">masked-person</span><time datetime="2026-12-15T12:00:00Z"></time></div>';
  const outside=document.createElement('div');outside.className='fixture-chip';outside.innerHTML='<span class="value">999x</span><time datetime="2026-12-15T12:00:01Z"></time>';document.body.appendChild(outside);
 });
 const drain=()=>page.evaluate(()=>{const state=window as typeof window&{__aviatorAnonymousHistory?:{drain:()=>AnonymousChip[]}};return state.__aviatorAnonymousHistory?.drain()??[]});
 await expect.poll(async()=>page.evaluate(()=>document.querySelectorAll('#fixture-settled-history .value').length)).toBe(1);
 const chips=await drain();expect(chips).toEqual([{multiplier:'2.15x',timestamp:'2026-12-15T12:00:00Z'}]);expect(anonymousObservation(chips[0])?.fairness).toBe('missing-seeds');
 await page.evaluate(()=>{document.querySelector('#fixture-settled-history .player')!.textContent='another-name'});
 expect(await drain()).toEqual([]);
});

test('isolated browser stops on a 429 and carries Retry-After to the supervisor',async()=>{
 const previous=process.env.CHROMIUM_EXECUTABLE_PATH;process.env.CHROMIUM_EXECUTABLE_PATH=previous??chromium.executablePath();let requests=0;
 try{
  const result=await collectBrowser({endpoint:'https://example.com/game',signal:new AbortController().signal,onConnected:async()=>{},onBatch:async()=>{throw new Error('No round should be emitted')},read:async url=>{requests++;return{url,status:429,headers:{'retry-after':'300'},contentType:'text/html',bytes:new Uint8Array(),text:()=>''}}}).then(()=>null,e=>e);
  expect(result).toMatchObject({status:429,cooldownMs:300000});expect(requests).toBe(1);
 }finally{if(previous)process.env.CHROMIUM_EXECUTABLE_PATH=previous;else delete process.env.CHROMIUM_EXECUTABLE_PATH}
});
