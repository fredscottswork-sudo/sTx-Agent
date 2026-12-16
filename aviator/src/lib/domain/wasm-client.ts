import {z} from 'zod';
function workerCall(payload:Record<string,unknown>,signal?:AbortSignal):Promise<unknown>{
 return new Promise((resolve,reject)=>{
 const worker=new Worker('/workers/verify.js',{type:'module'});
 const cleanup=()=>{worker.terminate();clearTimeout(timeout);signal?.removeEventListener('abort',abort)};
 const abort=()=>{cleanup();reject(new Error('WASM operation cancelled'))};
 const timeout=setTimeout(()=>{cleanup();reject(new Error('WASM operation timed out'))},10000);
 worker.onmessage=e=>{cleanup();const result=z.object({error:z.string().optional()}).passthrough().safeParse(e.data);if(!result.success||result.data.error)reject(new Error(result.success?result.data.error:'Invalid worker output'));else resolve(e.data)};
 worker.onerror=()=>{cleanup();reject(new Error('WASM worker failed to initialize'))};
 if(signal?.aborted){abort();return}signal?.addEventListener('abort',abort,{once:true});worker.postMessage(payload);
 });
}
export async function wasmVerify(server:string,clients:[string,string,string],studio:boolean){return z.object({crash:z.number(),commitment:z.string()}).parse(await workerCall({action:'verify',server,clients,studio}))}
export async function recoverIntegerSeed(commitment:string,start:number,end:number){
 if(!/^[a-f0-9]{64}$/i.test(commitment)||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>4294967295||end-start>4000000)throw new Error('Use a 64-hex commitment and an integer range of at most 4,000,000 candidates');
 const count=Math.min(4,navigator.hardwareConcurrency||2),size=Math.ceil((end-start)/count),controller=new AbortController();
 try{
  const results=await Promise.all(Array.from({length:count},async(_,i)=>{
   const s=start+i*size,e=Math.min(end,s+size);if(s>=e)return '';
   return z.object({seed:z.string()}).parse(await workerCall({action:'recover',commitment,start:s,end:e},controller.signal)).seed;
  }));
  return results.find(Boolean)??null;
 }finally{controller.abort()}
}
