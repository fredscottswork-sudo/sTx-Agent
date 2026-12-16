import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {buildLabReport,tableDigest} from '../src/lib/public-lab/engine';
// Synthetic response only. Real provider receipt is tested separately, never inferred here.
function fixture(){const table=[{event:0,start:0,end:7,payout:0},{event:1,start:7,end:10,payout:200}];return buildLabReport({name:'VERYLOW',events:2,weight_range:10,rtp:.97},table,new Date().toISOString(),tableDigest(JSON.stringify(table)))}
test('default preset runs without a login, key, typed URL or AI calls',async({page})=>{
 const writes:string[]=[];page.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});
 await page.route('**/api/public-lab',r=>r.fulfill({json:fixture()}));await page.goto('/');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');
 await expect(page.getByLabel('Casino or test source',{exact:true})).toHaveValue('public-lab');await page.getByRole('button',{name:'Run public test'}).click();
 const result=page.getByRole('region',{name:'Published-table test result'});await expect(result).toBeVisible();await expect(result.getByText('Balance public test · not Aviator',{exact:true})).toBeVisible();await expect(result.locator('.odds-number')).toHaveText('30.0%');await expect(result.locator('.odds-grid>div')).toHaveCount(10);
 await expect(page.getByRole('region',{name:'Next-round odds result'})).toHaveCount(0);await page.getByLabel('Show chance of reaching').selectOption('5');await expect(result.locator('.odds-number')).toHaveText('0.0%');
 expect(writes).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations.filter(v=>v.impact==='critical'||v.impact==='serious')).toEqual([]);
 await page.getByRole('button',{name:'Stop',exact:true}).click();await expect(result).toHaveCount(0);await expect(page.getByRole('button',{name:'Run public test'})).toBeEnabled();
});
test('Aviator presets have clean real links but never inherit public-test odds',async({page})=>{
 let publicCalls=0;const writes:string[]=[];page.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});await page.route('**/api/public-lab',r=>{publicCalls++;return r.fulfill({json:fixture()})});
 await page.goto('/test');await page.getByRole('button',{name:'Run public test'}).click();await expect(page.getByRole('region',{name:'Published-table test result'})).toBeVisible();
 await page.getByRole('button',{name:'Select Aviator demo',exact:true}).click();await expect(page.getByLabel('Casino or test source')).toHaveValue('aviator-demo');await expect(page.getByRole('region',{name:'Published-table test result'})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Open free Aviator demo ↗'}).first()).toHaveAttribute('href','https://demo.spribe.io/launch/aviator?currency=USD&lang=EN');await page.getByRole('button',{name:'Run next-round odds'}).click();await expect(page.getByRole('heading',{name:'Waiting for casino data',exact:true})).toBeVisible();await expect(page.getByText('This Aviator link opens the game, but its live results feed is not connected. No next-round prediction test is running.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Use betPawa Uganda link',exact:true}).click();await expect(page.getByRole('link',{name:'Open betPawa Aviator ↗'}).first()).toHaveAttribute('href','https://www.betpawa.ug/casino/game/3187');await page.getByRole('button',{name:'Save betPawa preset',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Sign in below to save this preset.'})).toBeVisible();await expect(page.getByRole('region',{name:'Next-round odds result'})).toHaveCount(0);expect(publicCalls).toBe(1);expect(writes).toEqual([]);
});
test('public preset fails closed and rejects expired snapshots',async({page})=>{
 await page.route('**/api/public-lab',r=>r.fulfill({status:503,json:{error:'Unavailable'}}));await page.goto('/test');await page.getByRole('button',{name:'Run public test'}).click();await expect(page.getByRole('status').filter({hasText:'Public source unavailable or incomplete.'})).toBeVisible();await expect(page.locator('.odds-number')).toHaveCount(0);
 await page.getByRole('button',{name:'Stop',exact:true}).click();await page.unroute('**/api/public-lab');await page.route('**/api/public-lab',r=>{const report=fixture();report.source.retrievedAt='2020-01-01T00:00:00Z';return r.fulfill({json:report})});await page.getByRole('button',{name:'Run public test'}).click();await expect(page.getByRole('status').filter({hasText:'Source snapshot expired.'})).toBeVisible();await expect(page.locator('.odds-number')).toHaveCount(0);
});
test('setup presets are visible to guests and choose a known source without accepting arbitrary launch URLs',async({page})=>{
 await page.goto('/setup');await expect(page.getByRole('heading',{name:'Ready-made test and Aviator links',exact:true})).toBeVisible();await page.getByRole('button',{name:'Select Aviator demo',exact:true}).click();await expect(page).toHaveURL(/\/test\?source=aviator-demo$/);await expect(page.getByLabel('Casino or test source')).toHaveValue('aviator-demo');
 await page.goto('/test?source=https://example.invalid');await expect(page.getByLabel('Casino or test source')).toHaveValue('public-lab');
});
