import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
function fixture(){const server_seed='E2E_SYNTHETIC_ONLY',client_seeds=['a','b','c'],hash=createHash('sha512').update(server_seed+client_seeds.join('')).digest('hex'),e=1n<<52n,cents=97n*e/(e-BigInt('0x'+hash.slice(0,13)));return{round_no:'fixture',crash:Number(cents<100n?100n:cents)/100,server_seed,client_seeds,commitment:createHash('sha256').update(server_seed).digest('hex'),round_ts:'2026-12-15T00:00:00Z'}}
test('guest can review a local export without uploading it or enabling live predictions',async({page})=>{
 const writes:string[]=[];page.on('request',req=>{if(req.method()==='POST')writes.push(req.url())});
 await page.goto('/review');await expect(page.getByRole('heading',{level:1})).toContainText('Verify your own records');
 await page.getByLabel('Completed-round JSON file').setInputFiles({name:'authorized-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([fixture()]))});
 await page.getByRole('button',{name:'Review completed rounds'}).click();await expect(page.getByRole('heading',{name:'Completed-round review',exact:true})).toBeVisible();
 const panel=page.locator('.definition-list');await expect(panel).toContainText('verified1');await expect(page.getByText('SKIP · NO LIVE PROMOTION')).toBeVisible();
 expect(writes).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Clear local data'}).click();await expect(page.getByLabel('Or paste completed-round JSON')).toHaveValue('');await expect(page.getByRole('heading',{name:'Completed-round review',exact:true})).toHaveCount(0);
});
test('local review rejects credentials and duplicate round identities',async({page})=>{
 await page.goto('/review');const input=page.getByLabel('Or paste completed-round JSON');
 await input.fill(JSON.stringify([{round_no:'r',crash:2,token:'TEST_ONLY_REJECTED'}]));await page.getByRole('button',{name:'Review completed rounds'}).click();await expect(page.getByRole('alert').filter({hasText:'documented fields'})).toBeVisible();
 await input.fill(JSON.stringify([{round_no:'r',crash:2},{round_no:'r',crash:3}]));await page.getByRole('button',{name:'Review completed rounds'}).click();await expect(page.getByRole('alert').filter({hasText:'Duplicate'})).toBeVisible();
});
