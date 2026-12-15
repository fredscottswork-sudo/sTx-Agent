/** Offline, explicitly revealed fairness export only. No network or key recovery. */
import {readFile,writeFile,stat} from 'node:fs/promises';
import {diagnosePostround} from '../src/lib/operators/postround-diagnostics';
async function main(){
 const [input,output]=process.argv.slice(2);if(!input||!output)throw new Error('Use: npm run operator:diagnose -- input.json report.json');
 if((await stat(input)).size>16*1024*1024)throw new Error('Export exceeds the 16 MiB diagnostic limit.');
 const result=await diagnosePostround(JSON.parse(await readFile(input,'utf8')));await writeFile(output,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log('Post-round aggregate report written. No raw seeds or credentials are included.');
}
void main().catch(()=>{console.error('Post-round diagnostics failed. Check the bounded single-dataset export schema and choose a new output filename. No input values were logged.');process.exitCode=1});
