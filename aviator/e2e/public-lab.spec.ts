import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {buildLabReport,tableDigest} from '../src/lib/public-lab/engine';
const table=[{event:0,start:0,end:7,payout:0},{event:1,start:7,end:10,payout:200}];
// Synthetic UI contract only; never a claim of provider receipt or model validation.
function fixture(){return buildLabReport({name:'VERYLOW',events:2,weight_range:10,rtp:.97},table,new Date().toISOString(),tableDigest(JSON.stringify(table)))}
test('keyless no-AI lab renders the public-data contract with no login or provider calls',async({page})=>{
 const writes:string[]=[];page.on('request',request=>{if(request.method()==='POST')writes.push(request.url())});
 await page.route('**/api/public-lab',route=>route.fulfill({json:fixture()}));await page.goto('/lab');await page.getByRole('button',{name:'Reload public source'}).click();
 await expect(page.getByRole('heading',{level:1})).toContainText('No-AI probability test lab');await expect(page.getByText('NO AI REQUIRED',{exact:true})).toBeVisible();await expect(page.getByText('SKIP · STAKE 0',{exact:true})).toBeVisible();
 await expect(page.locator('.curve-data>div')).toHaveCount(10);await expect(page.getByRole('row')).toHaveCount(11);await expect(page.getByText('PUBLISHED TABLE · NOT A LIVE FEED',{exact:true})).toBeVisible();
 expect(writes).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations.filter(v=>v.impact==='serious'||v.impact==='critical')).toEqual([]);
});
test('public-source failure and expired snapshots do not fall back to invented data',async({page})=>{
 await page.route('**/api/public-lab',route=>route.fulfill({status:503,json:{error:'Unavailable'}}));await page.goto('/lab');await page.getByRole('button',{name:'Reload public source'}).click();await expect(page.getByRole('alert').filter({hasText:'Public source unavailable'})).toBeVisible();await expect(page.locator('.curve-data>div')).toHaveCount(0);
 await page.unroute('**/api/public-lab');await page.route('**/api/public-lab',route=>{const report=fixture();report.source.retrievedAt='2020-01-01T00:00:00Z';return route.fulfill({json:report})});await page.getByRole('button',{name:'Reload public source'}).click();await expect(page.getByRole('heading',{name:'Source snapshot expired'})).toBeVisible();await expect(page.locator('.curve-data>div')).toHaveCount(0);
});
