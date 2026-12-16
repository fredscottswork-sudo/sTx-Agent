import {createServer,type IncomingMessage,type ServerResponse} from 'node:http';
import {randomBytes} from 'node:crypto';
import {z} from 'zod';
import {baseline} from '../domain/engine';
import {CompanionEngine} from './engine';
import {captureOrigin,recipeSchema,DEFAULT_RECIPE} from './protocol';
import {companionPage} from './page';
import type {Site} from './browser';
export type BrowserDriver={open:(site:Site)=>Promise<void>;close:()=>Promise<void>;state:()=>{site:Site|null;name:string|null;origins:string[];error:string;open:boolean}};
const control=z.discriminatedUnion('action',[z.object({action:z.literal('open'),site:z.enum(['demo','betpawa-ug'])}).strict(),z.object({action:z.literal('close')}).strict(),z.object({action:z.literal('stop')}).strict(),z.object({action:z.literal('start'),origin:z.string().max(250),permission:z.literal(true),confirmed:z.boolean(),recipe:recipeSchema}).strict()]);
/** Loopback-only desktop server. It is deliberately not a cloud/token-upload endpoint. */
export function createCompanionServer(engine:CompanionEngine,browser:BrowserDriver){
 let mutating=false;
 const server=createServer(async(req:IncomingMessage,res:ServerResponse)=>{
  const address=server.address(),port=address&&typeof address==='object'?address.port:0,base=`http://127.0.0.1:${port}`;
  const send=(status:number,body:unknown)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','cross-origin-resource-policy':'same-origin','x-frame-options':'DENY'});res.end(JSON.stringify(body))};
  if(!['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket.remoteAddress??'')||req.headers.host!==`127.0.0.1:${port}`||req.headers.origin&&req.headers.origin!==base||req.headers['sec-fetch-site']==='cross-site'){send(403,{error:'Local same-origin access only.'});return}
  if(req.method==='GET'&&req.url==='/'){
   const nonce=randomBytes(18).toString('base64url');res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY','content-security-policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`});res.end(companionPage(nonce));return;
  }
  if(req.method==='GET'&&req.url==='/api/state'){send(200,{engine:engine.view(),browser:browser.state(),defaultRecipe:DEFAULT_RECIPE,curve:baseline().curve});return}
  if(req.method==='GET'&&req.url==='/api/export'){
   res.setHeader('content-disposition','attachment; filename="aviator-local-paper-record.json"');send(200,engine.export());return;
  }
  if(req.method!=='POST'||req.url!=='/api/control'){send(404,{error:'Not found'});return}
  if(req.headers.origin!==base||!/^application\/json(?:;|$)/i.test(req.headers['content-type']??'')){send(403,{error:'Local JSON controls require this page origin.'});return}
  if(mutating){send(409,{error:'Another browser control is still running.'});return}
  if(Number(req.headers['content-length']??0)>8192){send(413,{error:'Control too large.'});return}
  mutating=true;try{
   const chunks:Buffer[]=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8192){send(413,{error:'Control too large.'});return}chunks.push(Buffer.from(chunk))}
   const body=control.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
   if(body.action==='open')await browser.open(body.site);
   if(body.action==='close')await browser.close();
   if(body.action==='stop')engine.stop();
   if(body.action==='start'){
    const state=browser.state(),origin=captureOrigin(body.origin);
    if(!state.open||!origin||origin!==body.origin||!state.origins.includes(origin)){send(400,{error:'Choose an origin observed in the open game browser first.'});return}
    engine.start(origin,body.recipe,body.confirmed);
   }
   send(200,{ok:true});
  }catch{send(400,{error:'Control failed. Check browser setup, selected origin, mapping fields and permission. Do not paste tokens or raw traffic.'})}finally{mutating=false}
 });
 server.requestTimeout=10000;server.headersTimeout=10000;server.keepAliveTimeout=3000;
 return server;
}
