import {z} from 'zod';
import {serverDb} from '@/lib/supabase/server';
import {sameOrigin} from './origin';
export const connectionRequest=z.object({tenant:z.string().uuid(),url:z.string().min(3).max(2048),key:z.string().min(8).max(8192).optional()});
export async function connectionContext(req:Request){
 if(!sameOrigin(req))throw new Error('Invalid origin');
 if(Number(req.headers.get('content-length')??0)>12288)throw new Error('Request too large');
 const db=await serverDb();if(!db)throw new Error('Database not configured');
 const {data:{user}}=await db.auth.getUser();if(!user)throw new Error('Sign in and create a workspace first');
 const text=await req.text();if(text.length>12288)throw new Error('Request too large');
 const body=connectionRequest.parse(JSON.parse(text));
 const {error}=await db.rpc('reserve_connection_request',{t:body.tenant});if(error)throw new Error(error.message);
 return{db,body};
}
// Do not surface upstream URLs, headers, keys, raw HTML or response bodies in errors.
export function connectionError(error:unknown){
 const message=error instanceof Error?error.message:'';
 const safe=/^(Use a public|Local and|Private network|The hostname|This URL contains|Sign in|Database not configured|Invalid origin|Connection inspection limit|The site returned HTTP|The response is larger|Response size limit|Too many redirects|Credentialed requests|Workspace connection limit|Use a direct API|No supported|API key rejected)/.test(message);
 return Response.json({error:safe?message:'Connection could not be inspected. Check the public URL, access permissions and feed format.'},{status:400});
}
