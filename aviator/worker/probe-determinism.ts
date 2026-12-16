import {readFile,stat,writeFile} from 'node:fs/promises';
import {runDeterminism} from '../src/lib/determinism/runner';
async function main(){
 if(process.env.DETERMINISM_PROBES!=='1')throw new Error('Disabled');
 const [input,output]=process.argv.slice(2);if(!input||!output)throw new Error('Missing paths');
 if((await stat(input)).size>16*1024*1024)throw new Error('Input exceeds 16 MiB');
 const report=await runDeterminism(JSON.parse(await readFile(input,'utf8')),{enabled:true});
 await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log('Scoped matrix saved. No seeds, network requests, promotions or betting actions included.');
}
void main().catch(()=>{console.error('Probe run failed. Enable DETERMINISM_PROBES=1, supply a bounded authorized export, and choose a new output file. Input values were not logged.');process.exitCode=1});
