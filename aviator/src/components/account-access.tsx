'use client';
import {useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {useData} from '@/lib/data';
import {browserDb} from '@/lib/supabase/browser';
import {authEmailRedirect,authMessage} from '@/lib/auth/redirect';
import {privateLoginEmail,displayLogin} from '@/lib/auth/private-login';
import {PrivateAccount} from './private-account';
import {Panel} from './common';
import {Button} from './ui/button';
export function AccountAccess({message=''}:{message?:string}){
 const d=useData(),router=useRouter(),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[mode,setMode]=useState<'signin'|'signup'>('signin'),[busy,setBusy]=useState(false),[status,setStatus]=useState(message),[failed,setFailed]=useState(false);
 const perform=async(kind:'signin'|'signup'|'resend'|'reset')=>{
  if(busy)return;setBusy(true);setStatus('');setFailed(false);
  try{
   const privateAddress=privateLoginEmail(email),address=privateAddress??email.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))throw new Error('Enter your email address first.');
   if(kind!=='signin'&&privateAddress)throw new Error('Private accounts have no email recovery. Use your saved login ID and password.');
   const db=browserDb();if(!db)throw new Error('Account service is not configured.');
   const callback=authEmailRedirect(window.location.origin);
   if(kind==='signin'){
    const {error}=await db.auth.signInWithPassword({email:address,password});if(error)throw new Error(authMessage(error.code));
    setPassword('');await d.refresh();router.replace('/setup');return;
   }
   if(kind==='signup'){
    if(password.length<12)throw new Error('Choose a password with at least 12 characters.');
    const {data,error}=await db.auth.signUp({email:address,password,options:{emailRedirectTo:callback}});if(error)throw new Error(authMessage(error.code,'Account creation failed. Please try again later.'));
    setPassword('');
    if(data.session){await d.refresh();router.replace('/setup');return}
    setStatus('Check your email. Open the newest confirmation link in this same browser, then return here.');return;
   }
   if(kind==='resend'){
    const {error}=await db.auth.resend({type:'signup',email:address,options:{emailRedirectTo:callback}});if(error)throw new Error(authMessage(error.code,'Could not send a new confirmation. Wait a few minutes and retry.'));
    setStatus('If confirmation is needed, a fresh link has been requested. Use the newest email in this browser; check spam too.');return;
   }
   const {error}=await db.auth.resetPasswordForEmail(address,{redirectTo:authEmailRedirect(window.location.origin,'/account/password')});if(error)throw new Error(authMessage(error.code,'Could not request a password-reset email.'));
   setStatus('If this account exists, a password-reset link has been requested. Open the newest email in this browser.');
  }catch(error){setFailed(true);setStatus(error instanceof Error?error.message:'Account request failed.')}finally{setBusy(false)}
 };
 if(d.email)return <Panel title="Your account" subtitle={displayLogin(d.email)}><div className="form-actions"><Button onClick={()=>router.push('/test')}>Open live view</Button><Button variant="outline" onClick={async()=>{await browserDb()?.auth.signOut();await d.refresh();router.replace('/setup')}}>Sign out</Button></div></Panel>;
 const submit=(e:FormEvent)=>{e.preventDefault();void perform(mode)};
 return <><PrivateAccount/><Panel title={mode==='signin'?'Sign in':'Create your login'} subtitle="Sign in with your email or private login ID. Your workspace is prepared automatically."><form className="simple-form" onSubmit={submit}><label>{mode==='signup'?'Email':'Email or private login ID'}<input type={mode==='signup'?'email':'text'} autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" autoComplete={mode==='signup'?'new-password':'current-password'} required minLength={mode==='signup'?12:1} value={password} onChange={e=>setPassword(e.target.value)}/></label><div className="form-actions"><Button type="submit" disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in':'Create account'}</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>{setMode(mode==='signin'?'signup':'signin');setStatus('')}}>{mode==='signin'?'Create a login':'I already have a login'}</Button></div><div className="form-actions"><Button type="button" variant="ghost" disabled={busy} onClick={()=>void perform('resend')}>Resend confirmation</Button><Button type="button" variant="ghost" disabled={busy} onClick={()=>void perform('reset')}>Forgot password?</Button></div>{status&&<p role="status" className={failed?'text-red':''}>{status}</p>}</form></Panel></>;
}
