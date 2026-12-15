import {z} from 'zod';
export const VECTORS=['V1','V4','V5','V2','V3','V6','V7','V8'] as const;
export type Vector=typeof VECTORS[number];
export type Verdict='CONFIRMED'|'REFUTED'|'UNTESTED';
export const VECTOR_NAMES:Record<Vector,string>={V1:'Full seed pre-reveal',V2:'Hash-chain relations',V3:'Server seed reuse',V4:'Result in pre-settlement object',V5:'WebSocket arrival / render timing',V6:'Seed generator diagnostics',V7:'Explicit demo / live comparison',V8:'Signal / render timing'};
const timestamp=z.number().finite().nonnegative();
const seed=z.string().min(1).max(4096);
export const roundSchema=z.object({
 id:z.string().min(1).max(128),sequence:z.number().int().nonnegative(),takeoff_ms:timestamp,settled_ms:timestamp,
 server_seed:seed,client_seeds:z.tuple([seed,seed,seed]),commitment:z.string().regex(/^[a-f\d]{64}$/i),crash:z.number().finite().min(1),
 commitment_ms:timestamp,revealed_ms:timestamp,
}).strict().refine(r=>r.commitment_ms<=r.takeoff_ms&&r.takeoff_ms<r.settled_ms&&r.settled_ms<=r.revealed_ms,{message:'Invalid round chronology'});
export const eventSchema=z.object({
 round_id:z.string().min(1).max(128),received_ms:timestamp,kind:z.enum(['http','ws','signal']),
 // Export only these sanitized fields, never cookies, credentials or whole payloads.
 seed_candidates:z.array(z.string().regex(/^[A-Za-z0-9]{40}$/)).max(100).default([]),
 result:z.number().finite().min(1).optional(),final_result:z.boolean().default(false),
 dom_crash_ms:timestamp.optional(),clock_uncertainty_ms:z.number().finite().nonnegative().default(0),
}).strict();
export const captureSchema=z.object({
 version:z.literal(1),dataset:z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),operator_id:z.string().uuid(),
 authorization:z.literal('own-or-explicitly-authorized-export'),
 capture_id:z.string().regex(/^[a-f\d]{64}$/i),clock:z.literal('same-monotonic-clock'),
 // Coverage is scoped to supplied fields, not every operator endpoint.
 complete_vectors:z.array(z.enum(VECTORS)).max(8),
 rounds:z.array(roundSchema).max(10000),events:z.array(eventSchema).max(100000),
 comparison:z.object({dataset:z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),rounds:z.array(roundSchema).max(10000)}).strict().optional(),
}).strict().superRefine((d,ctx)=>{
 const ids=new Set<string>(),seq=new Set<number>();for(const r of d.rounds){if(ids.has(r.id)||seq.has(r.sequence))ctx.addIssue({code:'custom',message:'Duplicate round identity or sequence'});ids.add(r.id);seq.add(r.sequence)}
 if(d.events.some(e=>!ids.has(e.round_id)))ctx.addIssue({code:'custom',message:'Event references an unknown round'});
 if(new Set(d.complete_vectors).size!==d.complete_vectors.length)ctx.addIssue({code:'custom',message:'Duplicate coverage declaration'});
 if(d.comparison?.dataset===d.dataset)ctx.addIssue({code:'custom',message:'Comparison must be a separate dataset'});
 const comparisonIds=new Set<string>();for(const r of d.comparison?.rounds??[]){if(comparisonIds.has(r.id))ctx.addIssue({code:'custom',message:'Duplicate comparison identity'});comparisonIds.add(r.id)}
});
export type Capture=z.infer<typeof captureSchema>;
export type Round=z.infer<typeof roundSchema>;
export type ProbeResult={vector:Vector;verdict:Verdict;scope:'supplied-export-only';samples:number;required:number;findings:number;reason:string;metrics:Record<string,number|null>;promotion:'NONE'};
export function result(vector:Vector,samples:number,required:number,findings:number,complete:boolean,reason:string,metrics:ProbeResult['metrics']={}):ProbeResult{
 return{vector,verdict:findings?'CONFIRMED':complete&&samples>=required?'REFUTED':'UNTESTED',scope:'supplied-export-only',samples,required,findings,reason,metrics,promotion:'NONE'};
}
