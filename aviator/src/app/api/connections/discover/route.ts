import {connectionContext,connectionError} from '@/lib/server/connection-request';
import {discoverConnection} from '@/lib/connections/discovery';
import {publicFetch} from '@/lib/connections/network';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(req:Request){
 try{const {body}=await connectionContext(req);
 // Keys are scoped to the supplied endpoint and never forwarded to discovered assets.
 const report=await discoverConnection(body.url,url=>publicFetch(url,{headers:body.key&&url===new URL(body.url.includes('://')?body.url:`https://${body.url}`).href?{authorization:`Bearer ${body.key}`} : undefined}));
 return Response.json({...report,sample:report.sample.map(({round_no,crash,round_ts,fairness})=>({round_no,crash,round_ts,fairness}))});
 }catch(error){return connectionError(error)}
}
