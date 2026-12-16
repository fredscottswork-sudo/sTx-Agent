'use client';
import {useEffect,useState} from 'react';
import {z} from 'zod';
import {useData} from '@/lib/data';
import {browserDb} from '@/lib/supabase/browser';
import {pipelineReadiness} from '@/lib/connections/readiness';
import {Panel,Badge} from './common';
import {Button} from './ui/button';
export function ConnectionStatus({source,onRefresh}:{source?:{site_url:string;enabled:boolean;lease_until:string|null;last_seen_at:string|null;observed_count:number;verified_count:number};onRefresh:()=>Promise<void>}){
 const d=useData(),[hasKey,setHasKey]=useState<boolean|null>(null),[checked,setChecked]=useState(''),[busy,setBusy]=useState(false),[now,setNow]=useState(0);
 const provider=d.providers.find(p=>p.enabled&&p.kind==='openrouter')??d.providers.find(p=>p.enabled);
 useEffect(()=>{let active=true;setHasKey(null);setChecked('');const db=browserDb();if(db&&d.tenant&&provider)void db.rpc('provider_key_masks').then(({data,error})=>{const parsed=z.array(z.object({provider_id:z.string()})).safeParse(data);if(active)setHasKey(!error&&parsed.success?parsed.data.some(p=>p.provider_id===provider.id):null)});else setHasKey(false);return()=>{active=false}},[d.tenant,provider]);
 useEffect(()=>{setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(timer)},[]);
 if(!d.email)return null;
 const readiness=pipelineReadiness({hasKey,hasProvider:!!provider,site:source?.site_url??null,enabled:source?.enabled??false,leaseUntil:source?.lease_until??null,lastSeenAt:source?.last_seen_at??null,observed:source?.observed_count??0,verified:source?.verified_count??0,now});
 return <Panel title="Is it actually connected?" subtitle={readiness.headline} action={<Badge tone={readiness.receiving?'green':'amber'}>{readiness.receiving?'RECEIVING DATA':'NOT READY FOR LIVE PREDICTIONS'}</Badge>}><div className="simple-form"><div className="definition-list">{readiness.rows.map(row=><div className="pipeline-step" key={row.label}><div><strong>{row.label}</strong><p className="muted mini">{row.detail}</p></div><Badge tone={['OFFLINE','NOT IMPLEMENTED','MISSING'].includes(row.state)?'amber':'neutral'}>{row.state}</Badge></div>)}</div><div className="form-actions"><Button variant="outline" disabled={busy} onClick={async()=>{setBusy(true);try{await onRefresh();await d.refresh();setNow(Date.now())}finally{setBusy(false)}}}>Refresh connection status</Button>{provider&&<Button disabled={busy||hasKey!==true} onClick={async()=>{setBusy(true);setChecked('');try{const response=await fetch('/api/providers/test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({provider_id:provider.id})});const body=z.object({ok:z.boolean().optional(),error:z.string().optional()}).parse(await response.json());setChecked(response.ok&&body.ok?'Saved key accepted by the provider. Game collection is a separate connection.':body.error??'The saved key test failed.')}catch{setChecked('The key test could not complete. Retry shortly.')}finally{setBusy(false)}}}>{busy?'Checking…':'Test saved API key'}</Button>}</div>{checked&&<p role="status">{checked}</p>}</div></Panel>;
}
