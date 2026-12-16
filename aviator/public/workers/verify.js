import init,{crash,commitment,recover_integer_seed} from '../wasm/aviator_verifier.js';
const ready=init();
self.onmessage=async({data})=>{
 try{await ready;
  if(data.action==='recover'){
   if(!Number.isSafeInteger(data.start)||!Number.isSafeInteger(data.end)||data.start<0||data.end>4294967295||data.end-data.start>1000000)throw new Error('Invalid shard');
   self.postMessage({seed:recover_integer_seed(data.commitment,data.start,data.end)});
  }else if(data.action==='verify'){
   const {server,clients,studio}=data;
   if(typeof server!=='string'||!Array.isArray(clients)||clients.length!==3||!clients.every(c=>typeof c==='string'))throw new Error('Invalid seeds');
   self.postMessage({crash:crash(server,...clients,studio===true),commitment:commitment(server)});
  }else throw new Error('Unknown worker action');
 }catch(e){self.postMessage({error:e instanceof Error?e.message:'WASM operation failed'})}
};
