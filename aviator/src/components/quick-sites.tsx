'use client';
import {QUICK_SITES} from '@/lib/operators/quick-sites';
import {Panel,Badge} from './common';
import {Button} from './ui/button';
export function QuickSites({onChoose}:{onChoose:(id:string)=>void}){
 return <Panel title="Ready-made test and Aviator links" subtitle="No URL typing. Game links and connected prediction sources are labeled separately."><div className="quick-sites">{QUICK_SITES.map(site=><article key={site.id}><Badge tone={site.kind==='published-table'?'green':'amber'}>{site.status}</Badge><h3>{site.name}</h3><p>{site.detail}</p><div className="form-actions"><Button variant="outline" onClick={()=>onChoose(site.id)}>{site.button}</Button>{site.kind!=='published-table'&&<a href={site.url} target="_blank" rel="noopener noreferrer">{site.kind==='demo'?'Open free Aviator demo ↗':'Open betPawa Aviator ↗'}</a>}</div></article>)}</div></Panel>;
}
