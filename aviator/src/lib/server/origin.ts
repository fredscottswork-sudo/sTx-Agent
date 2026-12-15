/** Reverse-proxy-safe same-origin validation; never trusts arbitrary forwarded hosts. */
export function sameOrigin(req:Request):boolean{
 const raw=req.headers.get('origin');if(!raw)return false;
 try{const origin=new URL(raw);if(origin.username||origin.password||origin.pathname!=='/')return false;
 const host=req.headers.get('host');
 const known=[new URL(req.url).origin,process.env.APP_ORIGIN,...[process.env.VERCEL_URL,process.env.VERCEL_BRANCH_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).map(h=>`https://${h}`)];
 if(host)known.push(`https://${host}`);
 return known.includes(origin.origin);
 }catch{return false}
}
