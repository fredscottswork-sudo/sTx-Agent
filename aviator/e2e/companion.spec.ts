import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {CompanionEngine} from '../src/lib/companion/engine';
import {createCompanionServer} from '../src/lib/companion/server';
// Synthetic browser driver and messages. NOT a real betPawa login/feed verification.
test('local companion requires timing consent, freezes a range, then scores the later round',async({page})=>{
 const engine=new CompanionEngine();let open=false;
 const server=createCompanionServer(engine,{open:async()=>{open=true},close:async()=>{open=false;engine.stop()},state:()=>({open,site:open?'demo':null,name:open?'Synthetic demo fixture':null,origins:open?['https://game.example.com']:[],error:''})});
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();const url=`http://127.0.0.1:${address&&typeof address==='object'?address.port:0}`;
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(url);await expect(page.locator('#range')).toHaveText('—');await page.getByRole('button',{name:'Open game browser',exact:true}).click();await expect(page.getByLabel('Observed game origin')).toHaveValue('https://game.example.com');
  await page.getByRole('checkbox',{name:/I may collect/}).check();await page.getByRole('button',{name:'Start read-only capture',exact:true}).click();
  let now=Date.now();engine.ingest(JSON.stringify({event:'round.open',roundId:40,timestamp:now,bettingClosesAt:now+25000}),now);await expect(page.locator('#range')).toHaveText('—');await expect(page.locator('#counts')).toContainText('1 mapped events');
  await page.getByRole('checkbox',{name:/I checked that round IDs/}).check();await page.getByRole('button',{name:'Start read-only capture',exact:true}).click();await expect(page.getByRole('button',{name:'Start read-only capture',exact:true})).toBeEnabled();
  now=Date.now();engine.ingest(JSON.stringify({event:'round.open',roundId:42,timestamp:now,bettingClosesAt:now+25000}),now);await expect(page.locator('#range')).toHaveText('1.20x – below 5.00x');await expect(page.locator('#round')).toContainText('Round 42');await expect(page.getByText('Decision: SKIP · Stake 0',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations.filter(v=>v.impact==='critical'||v.impact==='serious')).toEqual([]);
  // Advance the engine's synthetic receive clock beyond the frozen deadline; no live game involved.
  engine.ingest(JSON.stringify({event:'round.settled',roundId:42,timestamp:now+26000,crashPoint:2.3}),now+26000);await expect(page.locator('#range')).toHaveText('—');await expect(page.locator('#score')).toContainText('1 in-band / 1 scored');await expect(page.locator('#records')).toContainText('2.3x');
  const response=await page.request.get(url+'/api/export'),ledger=await response.json();expect(ledger.records[0]).toMatchObject({roundId:'42',decision:'SKIP',outcome:2.3,scored:true});expect(ledger.records[0].curve).toHaveLength(10);expect(ledger.assurance).toContain('Unverified');
  await page.getByRole('button',{name:'Stop capture',exact:true}).click();await expect(page.locator('#reason')).toContainText('Capture stopped');expect(errors).toEqual([]);
 }finally{await page.goto('about:blank');server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()))}
});
test('computer download page labels unsupported feed and does not ask for a casino token',async({page})=>{
 await page.goto('/companion');await expect(page.getByRole('heading',{name:'Local Aviator companion.',exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Download companion ZIP',exact:true})).toHaveAttribute('href','/downloads/aviator-local-companion.zip');await expect(page.getByText(/real betPawa protocol integration still UNTESTED/)).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await page.locator('input').count()).toBe(0);const zip=await page.request.get('/downloads/aviator-local-companion.zip');expect(zip.ok()).toBe(true);expect((await zip.body()).subarray(0,2).toString()).toBe('PK');
});
