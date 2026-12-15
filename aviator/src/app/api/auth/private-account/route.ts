import {randomBytes,createHmac} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {sameOrigin} from '@/lib/server/origin';
import {boundedText} from '@/lib/server/body';
import {PRIVATE_DOMAIN} from '@/lib/auth/private-login';
export const runtime='nodejs';export const maxDuration=20;
const headers={'cache-control':'no-store, private','referrer-policy':'no-referrer','pragma':'no-cache'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:'Invalid origin'},403);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(process.env.PRIVATE_ACCOUNTS_ENABLED!=='1'||!url||!key)return reply({error:'Private login creation is not enabled on this deployment.'},503);
 let body:unknown;try{body=JSON.parse(await boundedText(req,1024))}catch{return reply({error:'Invalid request'},400)}
 if(!z.object({acknowledge_no_recovery:z.literal(true)}).strict().safeParse(body).success)return reply({error:'Acknowledge that private logins have no email recovery.'},400);
 // Vercel sets this header. Outside Vercel, share one local bucket instead of trusting proxy input.
 const address=process.env.VERCEL==='1'?(req.headers.get('x-vercel-forwarded-for')??'unknown').split(',')[0].trim().slice(0,128):'local';
 const day=new Date().toISOString().slice(0,10),fingerprint=createHmac('sha256',key).update(`private-signup:${day}:${address}`).digest('hex');
 const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const {error:quota}=await admin.rpc('reserve_private_signup',{fingerprint});
  if(quota)return reply({error:'Private account creation is temporarily limited. Try later.'},429);
  const login_id=`stx-${randomBytes(12).toString('hex')}`,password=randomBytes(24).toString('base64url');
  // Only this internally generated .invalid identity is confirmed. No real email can be supplied here.
  const {data,error}=await admin.auth.admin.createUser({email:`${login_id}@${PRIVATE_DOMAIN}`,password,email_confirm:true,user_metadata:{private_login:true}});
  if(error||!data.user)return reply({error:'Could not create a private login. Please try later.'},503);
  return reply({login_id,password,recovery:'NONE',role:'standard-user'},201);
 }catch{return reply({error:'Could not create a private login. Please try later.'},503)}
}
