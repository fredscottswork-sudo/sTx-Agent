import {betpawaSource} from '../operators/betpawa';
export type PipelineInput={hasKey:boolean|null;hasProvider:boolean;site:string|null;enabled:boolean;leaseUntil:string|null;lastSeenAt:string|null;observed:number;verified:number;now:number};
export function pipelineReadiness(s:PipelineInput){
 const connected=!!s.site;
 const worker=connected&&s.enabled&&!!s.leaseUntil&&Date.parse(s.leaseUntil)>s.now;
 const receiving=worker&&!!s.lastSeenAt&&s.now-Date.parse(s.lastSeenAt)>=-60000&&s.now-Date.parse(s.lastSeenAt)<45000&&s.observed>0;
 const profile=connected?betpawaSource(s.site!):null;
 const integrationMissing=!!profile; // These supplied browser profiles have no inspected live protocol/selector recipe.
 const headline=!connected?'Add your game link':!s.enabled?'Collection is paused':integrationMissing?'Game link saved; betPawa collection is not implemented':!worker?'Setup saved; the live collector is offline':!receiving?'Collector connected; waiting for real results':s.verified===0?'Receiving results; seed verification is still missing':'Receiving verified rounds; model evidence gates still apply';
 return{worker,receiving,integrationMissing,headline,rows:[
  {label:'AI API key',state:s.hasKey===null?'CHECK UNAVAILABLE':s.hasKey?'SAVED':s.hasProvider?'MISSING':'NOT SET',detail:'AI access is separate from game data. Saving a key does not start a round feed.'},
  {label:'Game link',state:connected?'SAVED':'MISSING',detail:connected?'The source URL is stored. This alone does not establish a working feed.':'Save your authorized game link in Setup.'},
  {label:'Live collector',state:!connected?'NOT CONFIGURED':!s.enabled?'PAUSED':worker?'HEARTBEAT ACTIVE':'OFFLINE',detail:worker?'An unexpired worker lease is present; results below establish actual receipt.':'No active collector lease. The Vercel website is not the continuous browser collector.'},
  {label:'Game integration',state:!connected?'NOT CONFIGURED':integrationMissing?'NOT IMPLEMENTED':'RESULTS REQUIRED',detail:integrationMissing?'The saved betPawa profile has no working authenticated browser/iframe capture recipe. A worker host alone will not complete this integration.':'Only actual received and verified records establish feed compatibility.'},
  {label:'Received / verified rounds',state:`${s.observed} / ${s.verified}`,detail:s.verified?'Validated probability improvement still requires chronological evaluation.':'No verified source data is available for an operator-trained prediction.'}
 ]};
}
