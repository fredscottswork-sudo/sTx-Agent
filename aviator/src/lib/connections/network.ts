import {lookup} from 'node:dns/promises';
import {Agent,request} from 'undici';
import ipaddr from 'ipaddr.js';
import type {LookupFunction} from 'node:net';

export function publicAddress(address:string):boolean{
 try{if(address.includes('%'))return false;let ip=ipaddr.parse(address);if(ip.kind()==='ipv6'&&(ip as ipaddr.IPv6).isIPv4MappedAddress())ip=(ip as ipaddr.IPv6).toIPv4Address();return ip.range()==='unicast'}catch{return false}
}
export function webUrl(input:string, websocket=false):URL{
 if(input.length>2048)throw new Error('The URL is too long.');
 const url=new URL(input.includes('://')?input:`https://${input}`);
 if(!(websocket?['https:','wss:']:['https:']).includes(url.protocol)||url.port&&url.port!=='443'||url.username||url.password)throw new Error('Use a public HTTPS URL without embedded credentials or a custom port.');
 const hostname=url.hostname.replace(/^\[|\]$/g,'').toLowerCase();
 if(!hostname.includes('.')||hostname.endsWith('.localhost')||hostname.endsWith('.local')||hostname.endsWith('.internal')||hostname.endsWith('.test')||hostname==='localhost'||hostname.includes('%'))throw new Error('Local and private network addresses are not allowed.');
 if(ipaddr.isValid(hostname)&&!publicAddress(hostname))throw new Error('Private network addresses are not allowed.');
 if([...url.searchParams.keys()].some(k=>/token|key|secret|password|signature|ticket|session|jwt|auth|credential/i.test(k)))throw new Error('This URL contains credentials. Use a clean endpoint and the secure API key field.');
 url.hash='';return url;
}
export async function pinnedLookup(url:URL,resolver:typeof lookup=lookup):Promise<LookupFunction>{
 const hostname=url.hostname.replace(/^\[|\]$/g,'');
 const records=await resolver(hostname,{all:true,verbatim:true});
 if(!records.length||records.some(r=>!publicAddress(r.address)))throw new Error('The hostname resolves to a private or unsupported network.');
 // Validate and PIN the addresses used by the actual TLS connection. A separate
 // preflight lookup alone would leave a DNS-rebinding SSRF window.
 return (_host,options,callback)=>{
  if(_host.replace(/^\[|\]$/g,'')!==hostname){callback(new Error('Unexpected connection host'),'',4);return}
  if(options.all)callback(null,records);else callback(null,records[0].address,records[0].family);
 };
}
export type PublicResponse={url:string;status:number;contentType:string;bytes:Uint8Array;headers:Record<string,string>;text:()=>string};
export async function publicFetch(input:string,options:{headers?:Record<string,string>;maxBytes?:number;timeout?:number;redirects?:number}={}):Promise<PublicResponse>{
 let url=webUrl(input);const max=options.maxBytes??524288;
 for(let hop=0;hop<=Math.min(options.redirects??2,3);hop++){
  const dispatcher=new Agent({connect:{lookup:await pinnedLookup(url)}});
  try{
   const response=await request(url,{dispatcher,method:'GET',headers:{accept:'application/json,text/html;q=0.9,*/*;q=0.5','accept-encoding':'identity','user-agent':'STX-Aviator-Connector/0.2 (public read-only discovery)',...options.headers},signal:AbortSignal.timeout(options.timeout??6000),headersTimeout:6000,bodyTimeout:4000});
   const headers=Object.fromEntries(Object.entries(response.headers).filter((p):p is [string,string]=>typeof p[1]==='string'));
   if(response.statusCode>=300&&response.statusCode<400&&headers.location){await response.body.dump();const next=webUrl(new URL(headers.location,url).href);if(options.headers&&next.origin!==url.origin)throw new Error('Credentialed requests cannot redirect to another origin.');url=next;continue}
   if(Number(headers['content-length']??0)>max){response.body.destroy();throw new Error('The response is larger than the connection inspection limit.')}
   const chunks:Buffer[]=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>max){response.body.destroy();throw new Error('Response size limit exceeded.')}chunks.push(Buffer.from(chunk))}
   const bytes=new Uint8Array(Buffer.concat(chunks));return{url:url.href,status:response.statusCode,contentType:headers['content-type']??'',bytes,headers,text:()=>new TextDecoder().decode(bytes)};
  }finally{await dispatcher.close()}
 }
 throw new Error('Too many redirects.');
}
