import {chromium,type Browser,type BrowserContext} from 'playwright-core';
import {captureOrigin} from './protocol';
import {CompanionEngine} from './engine';
export const COMPANION_SITES={demo:{name:'SPRIBE Aviator demo',url:'https://demo.spribe.io/launch/aviator?currency=USD&lang=EN'},'betpawa-ug':{name:'betPawa Uganda Aviator',url:'https://www.betpawa.ug/casino/game/3187'}} as const;
export type Site=keyof typeof COMPANION_SITES;
export class LocalBrowser{
 private browser:Browser|null=null;private context:BrowserContext|null=null;private generation=0;private opening=false;
 origins=new Set<string>();site:Site|null=null;error='';
 constructor(readonly engine:CompanionEngine){}
 async open(site:Site){
  if(this.opening)throw new Error('BROWSER_BUSY');this.opening=true;try{
   await this.close();const generation=this.generation;this.site=site;
   // Never pass database/provider credentials inherited by the Node process into Chromium.
   const env=Object.fromEntries(Object.entries(process.env).filter(([k,v])=>v&&/^(PATH|HOME|USERPROFILE|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|LOCALAPPDATA|APPDATA|DISPLAY|WAYLAND_DISPLAY|XDG_RUNTIME_DIR|LD_LIBRARY_PATH)$/i.test(k))) as Record<string,string>;
   this.browser=await chromium.launch({headless:false,chromiumSandbox:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{}),env});
   this.context=await this.browser.newContext({acceptDownloads:false,permissions:[]});
   this.context.on('page',page=>{
    page.on('framenavigated',frame=>{if(generation!==this.generation)return;const origin=captureOrigin(frame.url());if(origin&&this.origins.size<24)this.origins.add(origin)});
    page.on('websocket',socket=>{
     const origin=captureOrigin(socket.url());if(origin&&generation===this.generation&&this.origins.size<24)this.origins.add(origin);
     socket.on('framereceived',({payload})=>{
      if(generation!==this.generation||!this.engine.active||!origin||origin!==this.engine.origin)return;
      // Observe received normal game traffic only. Never send subscriptions, read cookies/headers,
      // export browser storage, capture screenshots/HAR, inspect auth responses or invoke a bet.
      if(typeof payload==='string')this.engine.ingest(payload);
     });
     socket.on('close',()=>{if(generation===this.generation&&this.engine.active&&origin===this.engine.origin)this.engine.disconnected()});
    });
   });
   this.browser.on('disconnected',()=>{if(generation===this.generation)this.engine.disconnected()});
   const page=await this.context.newPage();await page.goto(COMPANION_SITES[site].url,{waitUntil:'domcontentloaded',timeout:30000});this.error='';
  }catch{this.error='Browser could not open. Install companion Chromium, check internet access, and retry. No login data was recorded.';await this.close();throw new Error('BROWSER_OPEN_FAILED')}finally{this.opening=false}
 }
 async close(){this.generation++;this.engine.stop();this.origins.clear();this.site=null;const browser=this.browser;this.browser=null;this.context=null;await browser?.close().catch(()=>{})}
 state(){return{site:this.site,name:this.site?COMPANION_SITES[this.site].name:null,origins:[...this.origins],error:this.error,open:!!this.browser}}
}
