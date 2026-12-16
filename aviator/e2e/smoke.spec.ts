import {test,expect} from '@playwright/test';
const pages=[['dashboard','Flight deck'],['engine','Evidence, not intuition'],['agents','Your models. Your roles'],['keys','Keys stay in the vault'],['backtest','Prove it out of sample'],['operators','Connect a site. See the evidence.'],['settings','Set the boundaries']];
for(const [path,title] of pages)test(`${path} renders with no horizontal overflow`,async({page})=>{await page.goto(`/${path}`);await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');await expect(page.getByRole('heading',{level:1})).toContainText(title);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)});
test('no numerical results are fabricated',async({page})=>{await page.goto('/backtest');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');await expect(page.getByText('NOT RUN · No numerical results are fabricated.')).toBeVisible();await expect(page.getByRole('cell',{name:'Flat 1.5x',exact:true})).toBeVisible()});
test('guest actions fail closed',async({page})=>{await page.goto('/operators');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');await page.getByRole('button',{name:'Detect & connect'}).click();await expect(page.getByRole('status')).toContainText('Sign in and create a workspace')});
test('navigation shortcuts',async({page})=>{await page.goto('/dashboard');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');await page.keyboard.press('Alt+2');await expect(page).toHaveURL(/\/engine$/)});
test('betPawa presets distinguish unverified live markets from isolated demo',async({page})=>{
 await page.goto('/operators');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');
 const preset=page.getByLabel('betPawa market preset');await preset.selectOption({label:'Spribe demo · separate dataset'});
 await expect(page.getByLabel('Site or API URL')).toHaveValue('https://demo.spribe.io/launch/aviator?currency=USD&lang=EN');
 await expect(page.getByText('DEMO · betpawa-demo is isolated from live-market statistics.',{exact:false})).toBeVisible();
 await preset.selectOption('https://www.betpawa.ug/casino/game/3187');await expect(page.getByText('LIVE MARKET · route supplied, interface not yet independently verified.',{exact:false})).toBeVisible();
});
test('engine exposes all eight unresolved vectors without classifying the operator',async({page})=>{
 await page.goto('/engine');await expect(page.locator('.app-shell')).toHaveAttribute('data-ready','true');
 const matrix=page.getByRole('region',{name:'Determinism evidence matrix'});await expect(matrix.getByRole('row')).toHaveCount(9);await expect(matrix.getByText('UNTESTED',{exact:true})).toHaveCount(8);
 const rows=matrix.getByRole('row');await expect(rows.nth(1)).toContainText('V1');await expect(rows.nth(2)).toContainText('V4');await expect(rows.nth(3)).toContainText('V5');
 await page.getByLabel('Matrix dataset').selectOption('betpawa-demo');await expect(matrix.getByText('UNTESTED',{exact:true})).toHaveCount(8);await expect(page.getByText('No operator has earned a D-tier or statistical-only classification.',{exact:false})).toBeVisible();
});
