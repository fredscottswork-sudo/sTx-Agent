import {z} from 'zod';
export const providerSchema=z.object({id:z.string().uuid(),tenant_id:z.string().uuid(),kind:z.enum(['openai','anthropic','google','deepseek','mistral','groq','openrouter','compatible']),base_url:z.string().nullable(),model:z.string()});
export type ProviderConfig=z.infer<typeof providerSchema>;
const urls={openai:'https://api.openai.com/v1',anthropic:'https://api.anthropic.com/v1',google:'https://generativelanguage.googleapis.com/v1beta',deepseek:'https://api.deepseek.com',mistral:'https://api.mistral.ai/v1',groq:'https://api.groq.com/openai/v1',openrouter:'https://openrouter.ai/api/v1'};
export function providerTestRequest(provider:ProviderConfig,key:string){
 const base=provider.kind==='compatible'?provider.base_url:urls[provider.kind];
 if(!base)throw new Error('Missing compatible base URL');
 const url=new URL(`${base.replace(/\/$/,'')}/${provider.kind==='openrouter'?'auth/key':'models'}`);
 if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443')throw new Error('Invalid HTTPS provider endpoint');
 if(provider.kind==='compatible'&&!(process.env.PROVIDER_ALLOWED_HOSTS??'').split(',').filter(Boolean).includes(url.hostname))throw new Error('Compatible endpoint is not server-allowlisted');
 const headers:Record<string,string>={accept:'application/json'};
 if(provider.kind==='anthropic'){headers['x-api-key']=key;headers['anthropic-version']='2023-06-01'}
 else if(provider.kind==='google')headers['x-goog-api-key']=key;
 else headers.authorization=`Bearer ${key}`;
 return {url,headers};
}
