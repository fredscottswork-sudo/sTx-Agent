import {CompanionEngine} from '../../src/lib/companion/engine';
import {LocalBrowser} from '../../src/lib/companion/browser';
import {createCompanionServer} from '../../src/lib/companion/server';
const port=Number(process.env.COMPANION_PORT??4318);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('COMPANION_PORT must be 1024–65535');
const engine=new CompanionEngine(),browser=new LocalBrowser(engine),server=createCompanionServer(engine,browser);
server.on('error',()=>{console.error('Could not start the local companion. Check whether port 4318 is in use.');process.exitCode=1});
server.listen(port,'127.0.0.1',()=>{
 console.log(`Open http://127.0.0.1:${port} on this computer.`);
 console.log('Sign in only in the opened game browser. Do not paste a session token. No AI or cloud key is needed.');
 console.log('Generic protocol mapping only: actual betPawa/Spribe live capture is UNTESTED until matched to your game.');
});
let closing=false;const close=async()=>{if(closing)return;closing=true;engine.stop();server.close();await browser.close()};
process.on('SIGINT',()=>void close());process.on('SIGTERM',()=>void close());
