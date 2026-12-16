import {z} from 'zod';
const model=z.object({id:z.string().min(1).max(200),context_length:z.number().optional(),pricing:z.object({prompt:z.string(),completion:z.string()}),architecture:z.object({output_modalities:z.array(z.string()).optional()}).optional()});
export function selectFreeOpenRouterModel(payload:unknown):string{
 const parsed=z.object({data:z.array(z.unknown()).max(5000)}).parse(payload);
 const models=parsed.data.map(v=>model.safeParse(v)).filter(r=>r.success).map(r=>r.data).filter(m=>m.pricing.prompt.trim()!==''&&m.pricing.completion.trim()!==''&&Number(m.pricing.prompt)===0&&Number(m.pricing.completion)===0&&(m.id==='openrouter/free'||m.id.endsWith(':free'))&&(!m.architecture?.output_modalities||m.architecture.output_modalities.includes('text')));
 const selected=models.find(m=>m.id==='openrouter/free')??models.sort((a,b)=>(b.context_length??0)-(a.context_length??0)||a.id.localeCompare(b.id))[0];
 if(!selected)throw new Error('No free text model is available. Your key has not been saved; advanced setup can select a paid model explicitly.');return selected.id;
}
