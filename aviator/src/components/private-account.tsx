'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {z} from 'zod';
import {useData} from '@/lib/data';
import {browserDb} from '@/lib/supabase/browser';
import {privateLoginEmail} from '@/lib/auth/private-login';
import {Panel} from './common';
import {Button} from './ui/button';
const credentialSchema=z.object({login_id:z.string().regex(/^stx-[a-f0-9]{24}$/),password:z.string().min(24).max(128),recovery:z.literal('NONE'),role:z.literal('standard-user')});
export function PrivateAccount(){
 const d=useData(),router=useRouter(),[ack,setAck]=useState(false),[saved,setSaved]=useState(false),[credentials,setCredentials]=useState<z.infer<typeof credentialSchema>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');const active=useRef(false);
 if(d.email)return null;
 const create=async()=>{if(active.current)return;active.current=true;setBusy(true);setError('');try{
  const response=await fetch('/api/auth/private-account',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({acknowledge_no_recovery:ack})});
  const body:unknown=await response.json();if(!response.ok)throw new Error(z.object({error:z.string()}).parse(body).error);
  setCredentials(credentialSchema.parse(body));
 }catch(e){setError(e instanceof Error?e.message:'Account creation failed.')}finally{active.current=false;setBusy(false)}};
 const download=()=>{if(!credentials)return;const text=`Aviator private login\n\nLogin ID: ${credentials.login_id}\nPassword: ${credentials.password}\n\nSign in at the app Setup page. No email recovery is available. Store this file securely.\n`;const blob=new Blob([text],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='aviator-private-login.txt';a.click();URL.revokeObjectURL(url)};
 return <Panel title="No email? Create a private login" subtitle="No Gmail, phone number or confirmation email required. A standard account—not an administrator account."><div className="simple-form">{!credentials?<><p>Your login ID and strong password will be shown once here. There is no email password recovery.</p><label className="private-login-check"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>I will save my credentials; I understand there is no email recovery.</label><Button type="button" disabled={!ack||busy} onClick={()=>void create()}>{busy?'Creating…':'Create private login'}</Button></>:<><p role="status">Your private account is created. Save both fields before signing in.</p><label>Private login ID<input readOnly autoComplete="off" value={credentials.login_id}/></label><label>Private login password<input readOnly autoComplete="off" type="password" value={credentials.password}/></label><p>The download contains your password. Store it privately.</p><Button type="button" variant="outline" onClick={download}>Download login details</Button><label className="private-login-check"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/>I have saved my login ID and password.</label><Button type="button" disabled={!saved||busy} onClick={async()=>{if(active.current)return;active.current=true;setBusy(true);setError('');try{const db=browserDb();if(!db)throw new Error('Account service unavailable. Your saved credentials remain valid.');const {error}=await db.auth.signInWithPassword({email:privateLoginEmail(credentials.login_id)!,password:credentials.password});if(error)throw new Error('Could not sign in. Retry with your saved credentials.');setCredentials(null);await d.refresh();router.replace('/setup')}catch(e){setError(e instanceof Error?e.message:'Could not sign in.')}finally{active.current=false;setBusy(false)}}}>Sign in with my private account</Button></>}{error&&<p role="alert" className="text-red">{error}</p>}</div></Panel>;
}
