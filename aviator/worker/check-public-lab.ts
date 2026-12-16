import {loadPublicLab,publicLabError} from '../src/lib/public-lab/load';
// Explicit read-only integration check. No secrets, accounts, AI or fixtures.
async function main(){
 try{const report=await loadPublicLab();console.log(JSON.stringify(report,null,2))}
 catch(error){console.error('PUBLIC_SOURCE_CHECK_FAILED',publicLabError(error));console.error(error);process.exitCode=1}
}
void main();
