'use client';
import {type ReactNode,useState} from 'react';
import {ArrowUpRight,Check,LoaderCircle,ShieldCheck} from 'lucide-react';
import {Button} from './ui/button';
export function PageHeading({eyebrow,title,description,action}:{eyebrow:string;title:string;description:string;action?:ReactNode}){return <div className="page-heading"><div><div className="eyebrow"><span/>{eyebrow}</div><h1>{title}<span className="title-dot">.</span></h1><p>{description}</p></div>{action}</div>}
export function Panel({title,subtitle,action,children,className=''}:{title:string;subtitle?:string;action?:ReactNode;children:ReactNode;className?:string}){return <section className={`panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>}
export function Badge({children,tone='neutral'}:{children:ReactNode;tone?:'green'|'amber'|'red'|'neutral'}){return <span className={`badge ${tone}`}>{children}</span>}
export function Empty({title,detail,icon=true}:{title:string;detail:string;icon?:boolean}){return <div className="empty">{icon&&<div className="empty-icon"><ShieldCheck size={22}/></div>}<strong>{title}</strong><p>{detail}</p></div>}
export function ActionButton({children,action,variant='default'}:{children:ReactNode;action:()=>Promise<void>;variant?:'default'|'outline'}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[failed,setFailed]=useState(false);
 return <div className="action-wrap"><Button variant={variant} disabled={busy} onClick={async()=>{setBusy(true);setStatus('');try{await action();setStatus('Saved');setFailed(false)}catch(e){setStatus(e instanceof Error?e.message:'Action failed');setFailed(true)}finally{setBusy(false)}}}>{busy?<LoaderCircle size={14} className="spin"/>:status&&!failed?<Check size={14}/>:null}{children}</Button>{status&&<span role="status" className={failed?'action-status text-red':'action-status'}>{status}</span>}</div>;
}
export function ExternalArrow(){return <ArrowUpRight size={14}/>}
