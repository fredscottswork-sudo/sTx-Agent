import {NextResponse} from 'next/server';
import {serverDb} from '@/lib/supabase/server';
import {safeAuthNext} from '@/lib/auth/redirect';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const url=new URL(req.url),next=safeAuthNext(url.searchParams.get('next'));
 const finish=(path:string)=>{const response=NextResponse.redirect(new URL(path,url.origin));response.headers.set('cache-control','no-store');response.headers.set('referrer-policy','no-referrer');return response};
 if(url.searchParams.has('error')||url.searchParams.has('error_code'))return finish('/auth/help?reason=expired');
 const code=url.searchParams.get('code');if(!code||code.length>4096)return finish('/auth/help?reason=missing');
 const db=await serverDb();if(!db)return finish('/auth/help?reason=unavailable');
 try{
  const flowId=url.searchParams.get('sb_flow_id');
  const {error}=await db.auth.exchangeCodeForSession(code,flowId?{flowId}:undefined);if(error)return finish('/auth/help?reason=browser');
  const {data:{user}}=await db.auth.getUser();if(!user)return finish('/auth/help?reason=browser');
  // Only a verified authenticated caller can create their own workspace.
  const {error:workspaceError}=await db.rpc('bootstrap_tenant',{tenant_name:'My Aviator workspace'});
  if(workspaceError)return finish('/auth/help?reason=workspace');
  return finish(next);
 }catch{return finish('/auth/help?reason=unavailable')}
}
