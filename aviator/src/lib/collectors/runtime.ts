import {checkAccess,CollectorAccessError} from './access';
import {installHistoryObserver,anonymousObservation,type HistoryRecipe,type AnonymousChip} from '../operators/anonymous-history';
import WebSocket from 'ws';
import {chromium} from 'playwright-core';
import {getDomain} from 'tldts';
import {publicFetch,pinnedLookup,webUrl} from '../connections/network';
import {decodeFrame,extractRounds,type ObservedRound} from '../connections/normalize';
export type Sink=(rounds:ObservedRound[])=>Promise<void>;
export type CollectorOptions={endpoint:string;key?:string;signal:AbortSignal;onBatch:Sink;onConnected:()=>Promise<void>;read?:typeof publicFetch;anonymousHistory?:HistoryRecipe};
export const delay=(ms:number,signal:AbortSignal)=>new Promise<void>(resolve=>{const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve()};const timer=setTimeout(done,ms);signal.addEventListener('abort',done,{once:true});if(signal.aborted)done()});
export function retryDelay(failures:number,random=Math.random){return Math.floor(Math.min(60000,1500*2**Math.min(failures,6))*(.8+.4*random()))}
export async function collectRest(options:CollectorOptions){
 let connected=false;
 while(!options.signal.aborted){
  const response=await (options.read??publicFetch)(options.endpoint,{headers:options.key?{authorization:`Bearer ${options.key}`}:undefined,timeout:5000});
  checkAccess(response.status,response.headers??{});
  if(response.status!==200)throw new Error('UPSTREAM_HTTP');
  let payload:unknown;try{payload=JSON.parse(response.text())}catch{throw new Error('UNSUPPORTED_FORMAT')}
  const rounds=extractRounds(payload);if(!rounds.length)throw new Error('UNSUPPORTED_FORMAT');
  if(!connected){await options.onConnected();connected=true}await options.onBatch(rounds);await delay(1500,options.signal);
 }
}
/** Native WSS client, DNS pinned at connect; no redirects, arbitrary subprotocols,
 * subscription guessing, copied cookies or credentials in URLs. */
export async function collectWebSocket(options:CollectorOptions,bridge?:{onText:(text:string)=>void;attach:(send:(text:string)=>void)=>void}){
 const url=webUrl(options.endpoint,true);if(url.protocol!=='wss:')throw new Error('WSS_REQUIRED');
 const lookup=await pinnedLookup(url);
 if(options.signal.aborted)return;
 await new Promise<void>((resolve,reject)=>{
  const socket=new WebSocket(url,{lookup,followRedirects:false,handshakeTimeout:8000,maxPayload:262144,perMessageDeflate:false,headers:options.key?{authorization:`Bearer ${options.key}`}:{}});
  let connected=false,alive=true,pending=0;let pipeline=Promise.resolve();
  const fail=(error:Error)=>{socket.terminate();reject(error)};
  const abort=()=>socket.terminate();options.signal.addEventListener('abort',abort,{once:true});
  const ping=setInterval(()=>{if(socket.readyState!==WebSocket.OPEN)return;if(!alive){fail(new Error('HEARTBEAT_TIMEOUT'));return}alive=false;socket.ping()},20000);
  socket.on('pong',()=>{alive=true});
  socket.on('open',()=>{connected=true;void options.onConnected().catch(()=>fail(new Error('CHECKPOINT_FAILED')));bridge?.attach(text=>{if(text.length<=16384&&socket.readyState===WebSocket.OPEN)socket.send(text)})});
  socket.on('message',(data,binary)=>{
   if(binary)return;const text=data.toString();bridge?.onText(text);const rows=decodeFrame(text);if(!rows.length)return;
   if(++pending>20){fail(new Error('BACKPRESSURE'));return}
   pipeline=pipeline.then(()=>options.onBatch(rows)).then(()=>{pending--}).catch(()=>fail(new Error('PERSIST_FAILED')));
  });
  socket.on('unexpected-response',(_request,response)=>{const status=response.statusCode??0,header=response.headers['retry-after'];response.destroy();fail([401,403,429].includes(status)?new CollectorAccessError(status,Array.isArray(header)?header[0]:header):new Error('WEBSOCKET_HTTP_FAILURE'))});
  socket.on('error',()=>fail(new Error('WEBSOCKET_CONNECTION_FAILED')));
  socket.on('close',()=>{clearInterval(ping);options.signal.removeEventListener('abort',abort);void pipeline.finally(()=>{if(options.signal.aborted)resolve();else reject(new Error(connected?'WEBSOCKET_CLOSED':'WEBSOCKET_CONNECTION_FAILED'))})});
 });
}
export async function collectBrowser(options:CollectorOptions){
 if(options.key)throw new Error('BROWSER_KEYS_NOT_SUPPORTED');
 const executablePath=process.env.CHROMIUM_EXECUTABLE_PATH;if(!executablePath)throw new Error('BROWSER_NOT_CONFIGURED');
 const site=webUrl(options.endpoint),domain=getDomain(site.hostname,{allowPrivateDomains:true});if(!domain)throw new Error('PUBLIC_DOMAIN_REQUIRED');
 const browser=await chromium.launch({executablePath,headless:true,env:Object.fromEntries(Object.entries(process.env).filter(([k,v])=>!!v&&['PATH','HOME','TMPDIR','LD_LIBRARY_PATH'].includes(k))) as Record<string,string>,args:['--disable-dev-shm-usage','--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']});
 const controller=new AbortController();const abort=()=>{controller.abort();void browser.close()};options.signal.addEventListener('abort',abort,{once:true});
 const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false,permissions:[],ignoreHTTPSErrors:false});
 let pending=0,pipeline=Promise.resolve(),requests=0,epoch=Date.now(),socketAttempts=0,socketEpoch=Date.now(),openSockets=0;let failure:Error|undefined;
 const persist=(rows:ObservedRound[])=>{
  if(!rows.length||options.signal.aborted)return;
  if(++pending>20){failure=new Error('BACKPRESSURE');abort();return}
  pipeline=pipeline.then(()=>options.onBatch(rows)).then(()=>{pending--}).catch(()=>{failure=new Error('PERSIST_FAILED');abort()});
 };
 try{
  // No browser socket reaches the network directly. Fulfill ordinary public GETs
  // through the same DNS-pinned, size-bounded transport; block writes and trackers.
  await context.route('**/*',async route=>{
   if(Date.now()-epoch>60000){requests=0;epoch=Date.now()}
   try{
    const request=route.request();if(request.method()!=='GET'||++requests>180||['image','font','media'].includes(request.resourceType())){await route.abort();return}
    const target=webUrl(request.url());if(getDomain(target.hostname,{allowPrivateDomains:true})!==domain){await route.abort();return}
    const response=await (options.read??publicFetch)(target.href,{maxBytes:2*1024*1024,redirects:0});
    try{checkAccess(response.status,response.headers)}catch(error){failure=error instanceof Error?error:new Error('ACCESS_RESTRICTED');abort();return}
    // Never forward Set-Cookie, redirects, server auth challenges or upstream headers.
    await route.fulfill({status:response.status,headers:{'content-type':response.contentType},body:Buffer.from(response.bytes)});
    if(response.contentType.includes('json')){try{persist(extractRounds(JSON.parse(response.text())))}catch{/* Not a supported payload. */}}
   }catch{await route.abort().catch(()=>{})}
  });
  await context.routeWebSocket('**/*',async route=>{
   let counted=false;
   try{
    if(Date.now()-socketEpoch>60000){socketAttempts=0;socketEpoch=Date.now()}
    if(++socketAttempts>8||openSockets>=4)throw new Error('BROWSER_SOCKET_LIMIT');
    const target=webUrl(route.url(),true);if(getDomain(target.hostname,{allowPrivateDomains:true})!==domain)throw new Error('CROSS_SITE_SOCKET');
    openSockets++;counted=true;
    await collectWebSocket({...options,endpoint:target.href,key:undefined,signal:controller.signal,onBatch:async rows=>persist(rows),onConnected:async()=>{}},{onText:text=>route.send(text),attach:send=>route.onMessage(message=>{if(typeof message==='string')send(message)})});
   }catch(error){if(error instanceof CollectorAccessError||error instanceof Error&&error.message==='BROWSER_SOCKET_LIMIT'){failure=error;abort()}await route.close().catch(()=>{})}
   finally{if(counted)openSockets--}
  });
  const page=await context.newPage();page.on('popup',popup=>void popup.close());
  const response=await page.goto(site.href,{waitUntil:'domcontentloaded',timeout:30000});
  if(response)checkAccess(response.status(),response.headers());
  if(options.anonymousHistory)await page.evaluate(installHistoryObserver,options.anonymousHistory);
  await options.onConnected();
  while(!options.signal.aborted&&!controller.signal.aborted){
   // Conservative DOM fallback: stable round identity + explicit multiplier only.
   // Never infer a round ID from a position, invent timestamps or scrape seeds.
   const rows=await page.locator('[data-round-id][data-multiplier][data-round-status="settled"], [data-round-id][data-crash-point]').evaluateAll(elements=>elements.slice(0,100).map(el=>({round_id:el.getAttribute('data-round-id'),crash_point:el.getAttribute('data-crash-point'),multiplier:el.getAttribute('data-multiplier'),status:el.getAttribute('data-round-status'),timestamp:el.getAttribute('data-round-ts')})));
   persist(extractRounds(rows));
   if(options.anonymousHistory){
    const chips=await page.evaluate(()=>{const scope=window as typeof window&{__aviatorAnonymousHistory?:{drain:()=>AnonymousChip[]}};return scope.__aviatorAnonymousHistory?.drain()??[]});
    persist(chips.map(anonymousObservation).filter((r):r is ObservedRound=>r!==null));
   }
   await delay(1500,options.signal);
  }
  await pipeline;if(failure)throw failure;
 }catch(error){if(failure)throw failure;if(!options.signal.aborted)throw error}
 finally{options.signal.removeEventListener('abort',abort);controller.abort();await browser.close()}
}
