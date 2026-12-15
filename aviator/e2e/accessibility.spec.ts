import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for(const path of ['dashboard','engine','agents','keys','backtest','operators','settings'])test(`${path} has no serious accessibility violations`,async({page})=>{
 await page.goto(`/${path}`);await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(result.violations.filter(v=>v.impact==='critical'||v.impact==='serious')).toEqual([]);
});
test('compiled WASM workbench executes in browser',async({page})=>{
 await page.goto('/engine');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');await page.getByLabel('Server seed',{exact:true}).fill('a');await page.getByLabel('Client seed 1').fill('b');await page.getByLabel('Client seed 2').fill('c');await page.getByRole('button',{name:'Verify full input'}).click();await expect(page.locator('pre').filter({hasText:'POST-ROUND VERIFIED'})).toBeVisible();
});
