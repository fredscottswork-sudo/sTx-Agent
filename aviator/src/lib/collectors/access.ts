/** Polite cooldown policy, not a rate-limit/bot-detection probe. */
const MAX_WAIT=7*24*60*60*1000;
export function retryAfterMs(header:string|undefined,now=Date.now()):number|null{
 if(!header||header.length>128)return null;const trimmed=header.trim();
 const value=/^\d+(?:\.\d+)?$/.test(trimmed)?Number(trimmed)*1000:Date.parse(trimmed)-now;
 return Number.isFinite(value)&&value>=0?Math.min(MAX_WAIT,Math.ceil(value)):null;
}
export class CollectorAccessError extends Error{
 readonly cooldownMs:number;
 constructor(readonly status:number,header?:string,now=Date.now()){
  super(status===429?'RATE_LIMITED':'AUTH_OR_ACCESS_REQUIRED');this.name='CollectorAccessError';
  this.cooldownMs=Math.max(status===429?60000:1800000,retryAfterMs(header,now)??0);
 }
}
export function checkAccess(status:number,headers:Record<string,string>,now=Date.now()){
 if([401,403,429].includes(status))throw new CollectorAccessError(status,headers['retry-after'],now);
}
