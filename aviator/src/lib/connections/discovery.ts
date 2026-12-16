import {betpawaSource} from '../operators/betpawa';
import {getDomain} from 'tldts';
import {publicFetch,webUrl,type PublicResponse} from './network';
import {extractRounds,type ObservedRound} from './normalize';
export type Candidate={url:string;transport:'rest'|'websocket'|'browser';evidence:'verified-format'|'observed-format'|'page-reference'|'operator-profile';samples:number;completeSeeds:number};
export type Discovery={siteUrl:string;title:string;status:'ready'|'needs-browser'|'authentication-required'|'no-supported-feed';candidates:Candidate[];sample:ObservedRound[];steps:{label:string;state:'done'|'warning';detail:string}[]};
type Fetcher=(url:string)=>Promise<PublicResponse>;
export async function discoverConnection(input:string,fetcher:Fetcher=publicFetch):Promise<Discovery>{
 const url=webUrl(input),steps:Discovery['steps']=[];
 const source=betpawaSource(url.href);
 if(source)return{siteUrl:url.href,title:source.title,status:'needs-browser',sample:[],candidates:[{url:url.href,transport:'browser',evidence:'operator-profile',samples:0,completeSeeds:0}],steps:[
  {label:'Operator profile',state:'warning',detail:`${source.dataset}: supplied market route, not independently verified. A public browser collector is required; no endpoint paths are guessed.`},
  {label:'Integration readiness',state:'warning',detail:'Live iframe protocol and history selectors have not been captured. No authenticated profile or storageState is loaded.'},
  {label:'Evidence boundary',state:'warning',detail:'Tier 3 is informational only. DOM results cannot train verified models. Demo and each live market use distinct operator UUIDs.'}
 ]};
 const first=await fetcher(url.href);
 const base=webUrl(first.url);const output:Discovery={siteUrl:base.href,title:base.hostname,status:'no-supported-feed',candidates:[],sample:[],steps};
 if([401,403].includes(first.status)){output.status='authentication-required';steps.push({label:'Site access',state:'warning',detail:'This site requires login, rejects automated access, or has a geographic restriction. No access controls were bypassed.'});return output}
 if(first.status<200||first.status>=300)throw new Error(`The site returned HTTP ${first.status}. Check the URL or use the direct feed endpoint.`);
 steps.push({label:'Secure connection',state:'done',detail:'Public HTTPS endpoint reached; private networks and unsafe redirects blocked.'});
 const inspect=(response:PublicResponse)=>{
  try{const samples=extractRounds(JSON.parse(response.text()));if(samples.length){output.sample.push(...samples);output.candidates.push({url:response.url,transport:'rest',evidence:samples.some(s=>s.verifiedInput)?'verified-format':'observed-format',samples:samples.length,completeSeeds:samples.filter(s=>s.verifiedInput).length});return true}}catch{/* HTML and unsupported protocols remain untrusted data. */}return false;
 };
 if(inspect(first)){output.status='ready';steps.push({label:'Round feed detected',state:'done',detail:`Detected ${output.sample.length} round records and ${output.sample.filter(s=>s.verifiedInput).length} complete fairness inputs.`});return output}
 const html=first.text();output.title=html.match(/<title[^>]*>([^<]{1,160})<\/title>/i)?.[1]?.replace(/&amp;/g,'&').trim()??base.hostname;
 const sameSite=(candidate:URL)=>getDomain(candidate.hostname,{allowPrivateDomains:true})===getDomain(base.hostname,{allowPrivateDomains:true})&&!!getDomain(base.hostname,{allowPrivateDomains:true});
 const urls=new Set<string>();const assets=new Set<string>();
 const extract=(text:string,source:URL)=>{
  for(const match of text.matchAll(/(?:["'`])((?:https:\/\/|wss:\/\/|\/)[^\s"'`<>\\]{2,500})(?:["'`])/g)){
   try{const candidate=webUrl(new URL(match[1],source).href,true);if(!sameSite(candidate))continue;
    if(candidate.protocol==='wss:'){output.candidates.push({url:candidate.href,transport:'websocket',evidence:'page-reference',samples:0,completeSeeds:0});continue}
    if(/(?:round|history|crash|aviator|fairness|results)/i.test(candidate.pathname)&&!/(?:logout|delete|bet\/place|wallet|deposit|withdraw|admin)/i.test(candidate.pathname))urls.add(candidate.href);
   }catch{/* Never follow credentials, arbitrary schemes or private URLs. */}
  }
 };
 extract(html,base);
 for(const match of html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)){try{const script=webUrl(new URL(match[1],base).href);if(sameSite(script)&&/\.m?js(?:\?|$)/.test(script.href))assets.add(script.href)}catch{/* Unsupported asset. */}}
 // Inspect only assets the page actually references. No hidden path enumeration,
 // endpoint fuzzing, credentials extraction or fairness-panel bypass.
 for(const asset of [...assets].slice(0,3)){try{const response=await fetcher(asset);if(response.status===200)extract(response.text(),new URL(asset))}catch{/* Partial discovery is surfaced below. */}}
 for(const target of [...urls].filter(u=>u!==base.href).slice(0,4)){try{const response=await fetcher(target);if(response.status===200)inspect(response)}catch{/* A bad reference cannot break all discovery. */}}
 output.candidates=[...new Map(output.candidates.map(c=>[`${c.transport}:${c.url}`,c])).values()].sort((a,b)=>b.completeSeeds-a.completeSeeds||b.samples-a.samples).slice(0,12);
 output.sample=[...new Map(output.sample.map(r=>[r.round_no,r])).values()].slice(0,100);
 if(output.sample.length){output.status='ready';steps.push({label:'Public feed found',state:'done',detail:'A referenced endpoint returned recognizable rounds. Field mapping is automatic.'})}
 else{output.status='needs-browser';output.candidates.push({url:base.href,transport:'browser',evidence:'page-reference',samples:0,completeSeeds:0});steps.push({label:'Browser inspection needed',state:'warning',detail:'This page is rendered dynamically. An isolated browser collector must observe its ordinary public network traffic.'})}
 steps.push({label:'Fairness coverage',state:output.sample.some(s=>s.verifiedInput)?'done':'warning',detail:output.sample.some(s=>s.verifiedInput)?'Complete seed inputs detected; every result will still be independently verified.':'Multipliers without complete seed evidence are observations only. They cannot train or enable a predictive model.'});
 return output;
}
