import {EventEmitter} from 'node:events';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {DEFAULT_RECIPE} from '../src/lib/companion/protocol';
import {CompanionEngine} from '../src/lib/companion/engine';
const launch=vi.hoisted(()=>vi.fn());
vi.mock('playwright-core',()=>({chromium:{launch}}));
import {LocalBrowser,COMPANION_SITES} from '../src/lib/companion/browser';
afterEach(()=>{vi.unstubAllEnvs();launch.mockReset()});
function fixture(){const page=Object.assign(new EventEmitter(),{goto:vi.fn(async()=>{})});const context=Object.assign(new EventEmitter(),{newPage:vi.fn(async()=>{context.emit('page',page);return page})});const browser=Object.assign(new EventEmitter(),{newContext:vi.fn(async()=>context),close:vi.fn(async()=>{browser.emit('disconnected')})});launch.mockResolvedValue(browser);return{page,context,browser}}
function socket(url:string){return Object.assign(new EventEmitter(),{url:()=>url})}
describe('normal local browser observation boundary — mocked browser, not live source',()=>{
 it('opens only the fixed game, ephemeral context and sandboxed headed browser with sanitized environment',async()=>{
  const f=fixture(),engine=new CompanionEngine(),driver=new LocalBrowser(engine);vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','SYNTHETIC_SECRET');vi.stubEnv('OPENROUTER_API_KEY','SYNTHETIC_SECRET');
  await driver.open('betpawa-ug');expect(f.page.goto).toHaveBeenCalledWith(COMPANION_SITES['betpawa-ug'].url,expect.any(Object));expect(launch.mock.calls[0][0]).toMatchObject({headless:false,chromiumSandbox:true});expect(JSON.stringify(launch.mock.calls[0][0].env)).not.toContain('SYNTHETIC_SECRET');expect(f.browser.newContext).toHaveBeenCalledWith({acceptDownloads:false,permissions:[]});await driver.close();expect(f.browser.close).toHaveBeenCalledOnce();expect(engine.active).toBe(false);
 });
 it('reads received text only from the approved origin and invalidates old listeners across sessions',async()=>{
  const f=fixture(),engine=new CompanionEngine(),driver=new LocalBrowser(engine);await driver.open('demo');const approved=socket('wss://game.example.com/socket?token=SYNTHETIC_SECRET'),other=socket('wss://other.example.com/socket');f.page.emit('websocket',approved);f.page.emit('websocket',other);expect(driver.state().origins).toEqual(['https://game.example.com','https://other.example.com']);expect(JSON.stringify(driver.state())).not.toContain('SECRET');engine.start('https://game.example.com',DEFAULT_RECIPE,true);
  const at=Date.now(),payload=JSON.stringify({event:'round.open',roundId:42,timestamp:at,bettingClosesAt:at+5000});other.emit('framereceived',{payload});approved.emit('framesent',{payload});approved.emit('framereceived',{payload:Buffer.from(payload)});expect(engine.frames).toBe(0);approved.emit('framereceived',{payload});expect(engine.view().range?.roundId).toBe('42');approved.emit('close');expect(engine.active).toBe(false);await driver.close();engine.start('https://game.example.com',DEFAULT_RECIPE,true);approved.emit('framereceived',{payload});expect(engine.frames).toBe(0);engine.stop();
 });
 it('returns a safe generic launch failure without leaking a token-like error',async()=>{launch.mockRejectedValue(new Error('SYNTHETIC_SECRET'));const driver=new LocalBrowser(new CompanionEngine());await expect(driver.open('demo')).rejects.toThrow('BROWSER_OPEN_FAILED');expect(JSON.stringify(driver.state())).not.toContain('SYNTHETIC_SECRET');expect(driver.state().open).toBe(false)});
});
