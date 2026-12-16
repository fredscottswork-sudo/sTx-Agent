'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {useData} from '@/lib/data';
import {TARGETS} from '@/lib/domain/engine';
import {isFreshTimestamp} from '@/lib/models/freshness';
import {nextOddsSchema,usableNextOdds,oddsPercent,type NextOdds} from '@/lib/models/next-odds';
import {useConnections} from './connection-wizard';
import {AccountAccess} from './account-access';
import {PageHeading,Panel,Badge} from './common';
import {Button} from './ui/button';

export function OddsOutcome({casino,target,snapshot}:{casino:string;target:number;snapshot:NextOdds}){
 const point=snapshot.forecast.curve.find(p=>p.target===target)!;
 return <section className="odds-outcome" aria-label="Next-round odds result"><p className="odds-casino">{casino}</p><Badge tone={snapshot.forecast.confidence==='VALIDATED'?'green':'amber'}>{snapshot.forecast.confidence==='VALIDATED'?'VALIDATED PROBABILITIES':'PROVISIONAL · BASELINE ONLY'}</Badge><p className="odds-label">Chance of {target}x or higher</p><strong className="odds-number">{oddsPercent(point.probability)}</strong><p>Next-round probability estimate · not an exact crash result</p><div className="odds-verdict"><strong>SKIP · Stake 0</strong><span>No combined staking recommendation is enabled in this view.</span></div><div className="odds-grid" aria-label="All next-round odds">{snapshot.forecast.curve.map(p=><div key={p.target} className={p.target===target?'chosen':''}><span>{p.target}x or higher</span><strong>{oddsPercent(p.probability)}</strong></div>)}</div><p className="muted mini">Based on verified round {snapshot.based_on?.round_no}. Refreshes while running; hidden when the next result arrives or the feed expires.</p><details><summary>How this result was combined</summary><p>{snapshot.forecast.confidence==='VALIDATED'?'Verified source history + eligible frozen residual model.':'Verified source receipt + theoretical baseline for the configured game variant. No calibrated adjustment is active.'} AI is off. Unvalidated probes and AI opinions do not change these odds.</p></details></section>;
}

export function NextOddsScreen(){
 const d=useData(),health=useConnections();
 const [selection,setSelection]=useState(''),[target,setTarget]=useState<number>(2),[running,setRunning]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[snapshot,setSnapshot]=useState<{data:NextOdds;receivedAt:number}|null>(null),[now,setNow]=useState(0);
 const operators=d.operators.filter(o=>o.enabled),operator=operators.find(o=>o.id===(selection||d.flags.selected_operator))??operators[0];
 const source=health.connections.find(c=>c.operator_id===operator?.id&&c.enabled),latest=health.observations.find(r=>r.connection_id===source?.id);
 const clock=now||Date.now(),live=!!(source&&latest&&!health.error&&source.lease_until&&Date.parse(source.lease_until)>clock&&isFreshTimestamp(source.last_seen_at,45000,clock)&&isFreshTimestamp(latest.received_at,45000,clock));
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{
  setSnapshot(null);setError('');if(!running||!operator||!source)return;
  const controller=new AbortController();let pending=false;
  async function update(){if(pending)return;pending=true;setBusy(true);try{
   const response=await fetch(`/api/models/forecast?operator=${operator!.id}`,{cache:'no-store',signal:controller.signal});if(!response.ok)throw new Error('Forecast unavailable');
   const body=nextOddsSchema.parse(await response.json());if(body.operator_id!==operator!.id)throw new Error('Wrong source');
   if(!controller.signal.aborted){setSnapshot({data:body,receivedAt:Date.now()});setError('');setNow(Date.now())}
  }catch{if(!controller.signal.aborted){setSnapshot(null);setError('Could not retrieve verified odds. Retrying while running.')}}finally{pending=false;if(!controller.signal.aborted)setBusy(false)}}
  void update();const timer=setInterval(()=>void update(),15000);return()=>{controller.abort();clearInterval(timer)};
 },[running,operator?.id,source?.id]);
 const ready=running&&usableNextOdds(snapshot?.data??null,operator?.id,latest?.round_no,live,snapshot?.receivedAt??0,clock);
 const waiting=!d.email?'Sign in and choose your saved casino to run its forecast.':!operator?'Add your casino link in Setup first.':!source?'This casino has no connected round source.':!live?'The casino feed is not delivering fresh rounds.':snapshot&&!ready?'Waiting for the latest round to be verified.':'Checking the latest verified casino data.';
 return <><PageHeading eyebrow="NEXT-ROUND ODDS" title="Choose a casino. Run. See the odds" description="Your selected casino and its probability forecast, in one place. No AI key required."/><Panel title="Run your forecast" action={<Badge>AI OFF</Badge>}><div className="simple-form odds-controls"><div className="form-grid"><label>Casino<select aria-label="Casino" value={operator?.id??''} onChange={e=>{setSelection(e.target.value);setSnapshot(null);setRunning(false);setError('');setBusy(false)}}>{!operators.length&&<option value="">No casino connected</option>}{operators.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><label>Show chance of reaching<select aria-label="Show chance of reaching" value={target} onChange={e=>setTarget(Number(e.target.value))}>{TARGETS.map(t=><option key={t} value={t}>{t}x or higher</option>)}</select></label></div><div className="form-actions"><Button disabled={running||d.loading} onClick={()=>{setSnapshot(null);setError('');setRunning(true);setNow(Date.now());void health.refresh()}}>{running?(busy?'Checking casino…':'Running'):'Run next-round odds'}</Button>{running&&<Button variant="outline" onClick={()=>{setRunning(false);setSnapshot(null);setBusy(false);setError('')}}>Stop</Button>}<Button asChild variant="outline"><Link href="/setup">{operator?'Manage casino':'Connect casino'}</Link></Button></div><p className="muted mini">A percentage estimates the chance of reaching a multiplier. The casino name identifies the source—not a recommendation to switch casinos.</p></div></Panel><Panel title={ready?'Next-round odds':running?'Waiting for casino data':'Your next-round result'} subtitle={`Casino: ${operator?.name??'not selected'}`} action={<Badge tone={ready?'green':'amber'}>{ready?'FORECAST READY':running?'WAITING':'NOT RUNNING'}</Badge>}>{ready&&snapshot?<OddsOutcome casino={operator!.name} target={target} snapshot={snapshot.data}/>:<div className="simple-form" role="status"><strong className="odds-placeholder">—</strong><p>{running?(error||waiting):'Press Run to check the selected casino and display its next-round odds.'}</p>{running&&<p>No odds are being substituted from another game or an old round.</p>}</div>}</Panel>{!d.email&&<details className="odds-account" open={running}><summary>Sign in to your casino workspace</summary><AccountAccess/></details>}<p className="odds-links"><Link href="/lab">Separate no-AI calculation lab</Link> · <Link href="/review">Review completed-round data</Link></p></>;
}
