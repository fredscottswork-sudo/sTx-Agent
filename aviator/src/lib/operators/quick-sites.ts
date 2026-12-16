import {SPRIBE_DEMO_URL} from './betpawa';
/** Curated clean links only. Never persist a demo launch's session redirect. */
export const QUICK_SITES=[
 {id:'public-lab',name:'Balance public test',url:'/lab',kind:'published-table',status:'NO KEY · NOT AVIATOR',detail:'Working published probabilities and 1,000 public-seed replays. No login. Not a live casino feed.',button:'Use ready public test'},
 {id:'aviator-demo',name:'SPRIBE Aviator demo',url:SPRIBE_DEMO_URL,kind:'demo',status:'GAME LINK · NO FEED',detail:'Clean demo launch link. Game launch responded, but live rounds and fairness capture are not connected here.',button:'Select Aviator demo'},
 {id:'betpawa-ug',name:'betPawa Uganda · Aviator',url:'https://www.betpawa.ug/casino/game/3187',kind:'casino',status:'GAME LINK · NO FEED',detail:'Official Uganda Aviator page. This is real-money play, not the free demo. No deposit is needed to use this app; live collection is not connected.',button:'Use betPawa Uganda link'},
] as const;
export const BETPAWA_QUICK_URL=QUICK_SITES[2].url;
/** Treat known Aviator landing/game paths as the same preset, not other markets. */
export function isUgandaAviatorLink(input:string){
 try{const url=new URL(input);return url.protocol==='https:'&&url.hostname==='www.betpawa.ug'&&!url.username&&!url.password&&!url.port&&['/casino/game/3187','/aviator-crash-game'].includes(url.pathname)}catch{return false}
}
