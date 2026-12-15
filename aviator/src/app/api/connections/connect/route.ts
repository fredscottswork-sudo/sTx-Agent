import {connectionContext,connectionError} from '@/lib/server/connection-request';
import {discoverConnection} from '@/lib/connections/discovery';
import {publicFetch,webUrl} from '@/lib/connections/network';
import {extractRounds} from '@/lib/connections/normalize';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(req:Request){
 try{
  const {db,body}=await connectionContext(req);const url=webUrl(body.url,true);
  let transport:'rest'|'browser'|'websocket'='websocket',target=url.href,title=url.hostname,site=url.href.replace(/^wss:/,'https:');
  if(url.protocol!=='wss:'){
   if(body.key){
    const response=await publicFetch(url.href,{headers:{authorization:`Bearer ${body.key}`}});
    if([401,403].includes(response.status))throw new Error('API key rejected. This connection expects Bearer authentication.');
    if(response.status!==200||!extractRounds(JSON.parse(response.text())).length)throw new Error('No supported round records found at this API endpoint.');
    transport='rest';target=response.url;
   }else{
    const report=await discoverConnection(url.href);title=report.title;site=report.siteUrl;
    if(report.status==='authentication-required')throw new Error('The site returned HTTP 403. Supply an authorized direct feed endpoint and key.');
    const candidate=report.candidates.find(c=>c.samples>0)??report.candidates.find(c=>c.transport==='websocket')??report.candidates.find(c=>c.transport==='browser');
    if(!candidate)throw new Error('No supported public feed found. Use an authorized API endpoint.');
    target=candidate.url;transport=candidate.transport;
   }
  }
  // Revalidate even a discovered endpoint; DNS is pinned again for each collection.
  webUrl(target,true);
  const {data,error}=await db.rpc('connect_source',{t:body.tenant,display_name:title,site,target,kind:transport,secret:body.key??null});if(error)throw new Error(error.message);
  return Response.json({id:data,transport,status:'waiting-worker',detail:'Connection saved. An available collector will start automatically; status below shows when data actually arrives.'});
 }catch(error){return connectionError(error)}
}
