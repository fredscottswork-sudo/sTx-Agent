import {test,expect,chromium} from '@playwright/test';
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
