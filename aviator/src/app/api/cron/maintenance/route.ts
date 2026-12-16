import {createClient} from '@supabase/supabase-js';
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||req.headers.get('authorization')!==`Bearer ${secret}`)return Response.json({error:'Unauthorized'},{status:401});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return Response.json({error:'Database not configured'},{status:503});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const [sessions,models]=await Promise.all([
 db.from('sessions').update({active:false}).eq('active',true).lt('expires_at',new Date().toISOString()).select('id'),
 db.from('models').update({enabled:false}).eq('enabled',true).lt('created_at',new Date(Date.now()-7*86400000).toISOString()).select('id')]);
 if(sessions.error||models.error)return Response.json({error:'Maintenance failed'},{status:503});
 const result={event:'maintenance',expired_sessions:sessions.data.length,stale_models_disabled:models.data.length};console.log(JSON.stringify(result));return Response.json(result);
}
