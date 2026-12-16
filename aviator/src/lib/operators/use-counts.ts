'use client';
import {useEffect,useState} from 'react';
import {useData} from '../data';
import {browserDb} from '../supabase/browser';
export function useOperatorCounts(operator:string|undefined){
 const {tenant,rounds}=useData();
 const [state,setState]=useState<{tenant:string;operator:string;verified:number;total:number}|null>(null);
 useEffect(()=>{
  const db=browserDb();let live=true;if(!tenant||!operator||!db){setState(null);return}
  const update=async()=>{
   const [verified,total]=await Promise.all([
    db.from('rounds').select('id',{count:'exact',head:true}).eq('tenant_id',tenant).eq('operator_id',operator).eq('verified',true),
    db.from('rounds').select('id',{count:'exact',head:true}).eq('tenant_id',tenant).eq('operator_id',operator)
   ]);
   if(live)setState(!verified.error&&!total.error&&verified.count!==null&&total.count!==null?{tenant,operator,verified:verified.count,total:total.count}:null);
  };
  void update().catch(()=>{if(live)setState(null)});return()=>{live=false};
 },[tenant,operator,rounds]);
 const ready=state?.tenant===tenant&&state?.operator===operator;
 return{verified:ready?state?.verified??null:null,total:ready?state?.total??null:null};
}
