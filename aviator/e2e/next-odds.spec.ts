import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('main interface runs, names its source state and never replaces missing casino odds with lab numbers',async({page})=>{
 const providerWrites:string[]=[];page.on('request',r=>{if(r.method()==='POST'&&/agents\/run|providers\/test|setup\/openrouter/.test(r.url()))providerWrites.push(r.url())});
 await page.goto('/');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');await expect(page.getByRole('heading',{level:1})).toContainText('Choose a casino. Run. See the odds');
 await expect(page.getByLabel('Casino',{exact:true})).toHaveValue('');await expect(page.getByLabel('Show chance of reaching')).toHaveValue('2');await page.getByLabel('Show chance of reaching').selectOption('5');
 await page.getByRole('button',{name:'Run next-round odds'}).click();await expect(page.getByRole('heading',{name:'Waiting for casino data',exact:true})).toBeVisible();await expect(page.getByText('Sign in and choose your saved casino to run its forecast.',{exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Next-round odds result'})).toHaveCount(0);await expect(page.getByText('48.5%',{exact:true})).toHaveCount(0);await expect(page.getByText('37.15%',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations.filter(v=>v.impact==='critical'||v.impact==='serious')).toEqual([]);
 await page.getByRole('button',{name:'Stop',exact:true}).click();await expect(page.getByRole('heading',{name:'Your next-round result',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Run next-round odds'})).toBeEnabled();expect(providerWrites).toEqual([]);
});
