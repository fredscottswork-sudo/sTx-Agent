'use client';
import {createContext,useContext,useEffect,useCallback,useState,type ReactNode} from 'react';
import {z} from 'zod';
import {browserDb} from './supabase/browser';
const roundSchema=z.object({id:z.string(),operator_id:z.string(),round_no:z.string(),crash_verified:z.coerce.number().nullable(),crash_claimed:z.coerce.number(),verified:z.boolean(),mismatch:z.boolean(),round_ts:z.string(),tier_used:z.number(),hash_sha512:z.string().nullable(),determinism_tier:z.enum(['D1','D2','D3','D4','D5','D6','D7','D8','S']).nullish(),leak_source:z.string().nullish(),known_before_takeoff:z.boolean().nullish(),seed_pre_revealed:z.boolean().nullish(),chain_of:z.string().uuid().nullish(),latency_delta_ms:z.number().int().nullish()});
const operatorSchema=z.object({id:z.string(),name:z.string(),variant:z.string(),adapter:z.string(),endpoint:z.string().nullable(),fairness_url:z.string().nullable(),enabled:z.boolean()});
const providerSchema=z.object({id:z.string(),name:z.string(),kind:z.string(),model:z.string(),enabled:z.boolean()});
const runSchema=z.object({id:z.string(),role:z.string(),mode:z.string(),status:z.string(),transcript:z.unknown(),created_at:z.string()});
const sessionSchema=z.object({id:z.string(),operator_id:z.string().nullable(),balance:z.coerce.number(),active:z.boolean(),expires_at:z.string()});
const betSchema=z.object({id:z.string(),session_id:z.string(),pnl:z.coerce.number().nullable(),created_at:z.string()});
const auditSchema=z.object({id:z.string(),event:z.string(),created_at:z.string()});
const backtestSchema=z.object({id:z.string(),config:z.unknown(),results:z.unknown(),status:z.string(),git_sha:z.string(),created_at:z.string()});
export type Round=z.infer<typeof roundSchema>;
export type Operator=z.infer<typeof operatorSchema>;
export type Provider=z.infer<typeof providerSchema>;
type State={tenant:string|null;email:string|null;rounds:Round[];operators:Operator[];providers:Provider[];runs:z.infer<typeof runSchema>[];backtests:z.infer<typeof backtestSchema>[];flags:Record<string,unknown>;sessions:z.infer<typeof sessionSchema>[];bets:z.infer<typeof betSchema>[];audit:z.infer<typeof auditSchema>[];verifiedCount:number;totalCount:number;error:string;loading:boolean};
const empty:State={tenant:null,email:null,rounds:[],operators:[],providers:[],runs:[],backtests:[],flags:{},sessions:[],bets:[],audit:[],verifiedCount:0,totalCount:0,error:'',loading:true};
const Context=createContext<State&{refresh:()=>Promise<void>}>({...empty,refresh:async()=>{}});
export function DataProvider({children}:{children:ReactNode}){
 const [state,setState]=useState<State>(empty);
 const refresh=useCallback(async()=>{
  const db=browserDb();if(!db){setState({...empty,loading:false,error:'Database environment not configured'});return}
  try{
   const {data:{user},error:authError}=await db.auth.getUser();
   if(!user){setState({...empty,loading:false,error:authError && authError.name!=='AuthSessionMissingError'?'Authentication service unreachable':''});return}
   const {data:members,error:memberError}=await db.from('tenant_members').select('tenant_id').eq('user_id',user.id).limit(1);
   if(memberError)throw memberError;
   let tenant=z.array(z.object({tenant_id:z.string()})).parse(members)[0]?.tenant_id??null;
   if(!tenant){const {data:created,error}=await db.rpc('bootstrap_tenant',{tenant_name:'My Aviator workspace'});if(error)throw error;tenant=z.string().uuid().parse(created)}
   const [rounds,operators,providers,runs,backtests,flags,verified,total,sessions,bets,audit]=await Promise.all([
    db.from('rounds').select('*').eq('tenant_id',tenant).order('round_ts',{ascending:false}).limit(120),
    db.from('operators').select('*').eq('tenant_id',tenant).order('created_at'),
    db.from('providers').select('*').eq('tenant_id',tenant).order('created_at'),
    db.from('agent_runs').select('*').eq('tenant_id',tenant).order('created_at',{ascending:false}).limit(20),
    db.from('backtests').select('*').eq('tenant_id',tenant).order('created_at',{ascending:false}).limit(20),
    db.from('feature_flags').select('name,value').eq('tenant_id',tenant),
    db.from('rounds').select('id',{count:'exact',head:true}).eq('tenant_id',tenant).eq('verified',true),
    db.from('rounds').select('id',{count:'exact',head:true}).eq('tenant_id',tenant),
    db.from('sessions').select('id,operator_id,balance,active,expires_at').eq('tenant_id',tenant).order('created_at',{ascending:false}).limit(20),
    db.from('bets').select('id,session_id,pnl,created_at').eq('tenant_id',tenant).order('created_at',{ascending:true}).limit(1000),
    db.from('audit_log').select('id,event,created_at').eq('tenant_id',tenant).order('created_at',{ascending:false}).limit(8)
   ]);
   for(const result of [rounds,operators,providers,runs,backtests,flags,verified,total,sessions,bets,audit])if(result.error)throw result.error;
   const pairs=z.array(z.object({name:z.string(),value:z.unknown()})).parse(flags.data);
   setState({tenant,email:user.email??null,sessions:z.array(sessionSchema).parse(sessions.data),bets:z.array(betSchema).parse(bets.data),audit:z.array(auditSchema).parse(audit.data),rounds:z.array(roundSchema).parse(rounds.data),operators:z.array(operatorSchema).parse(operators.data),providers:z.array(providerSchema).parse(providers.data),runs:z.array(runSchema).parse(runs.data),backtests:z.array(backtestSchema).parse(backtests.data),flags:Object.fromEntries(pairs.map(p=>[p.name,p.value])),verifiedCount:verified.count??0,totalCount:total.count??0,error:'',loading:false});
  }catch(e){setState(s=>({...s,loading:false,error:e instanceof Error?e.message:'Database request failed'}))}
 },[]);
 useEffect(()=>{void refresh();const db=browserDb();const auth=db?.auth.onAuthStateChange(()=>{setTimeout(()=>void refresh(),0)});return()=>auth?.data.subscription.unsubscribe()},[refresh]);
 useEffect(()=>{const db=browserDb();if(!db||!state.tenant)return;const channel=db.channel(`live:${state.tenant}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'rounds',filter:`tenant_id=eq.${state.tenant}`},()=>void refresh()).on('postgres_changes',{event:'*',schema:'public',table:'agent_runs',filter:`tenant_id=eq.${state.tenant}`},()=>void refresh()).on('postgres_changes',{event:'*',schema:'public',table:'backtests',filter:`tenant_id=eq.${state.tenant}`},()=>void refresh()).subscribe();return()=>{void db.removeChannel(channel)}},[state.tenant,refresh]);
 return <Context.Provider value={{...state,refresh}}>{children}</Context.Provider>;
}
export const useData=()=>useContext(Context);
export async function saveFlag(tenant:string|null,name:string,value:unknown){
 const db=browserDb();if(!db||!tenant)throw new Error('Sign in and create a workspace first');
 const {error}=await db.from('feature_flags').upsert({tenant_id:tenant,name,value},{onConflict:'tenant_id,name'});if(error)throw error;
}
