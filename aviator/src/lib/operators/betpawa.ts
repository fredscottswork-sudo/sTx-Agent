/** Supplied market catalogue, NOT a claim that a route/provider was inspected. */
export const BETPAWA_MARKETS=[
 {market:'NG',host:'www.betpawa.ng',path:'/casino/game/3187',alternate:'/aviator-crash-game'},
 {market:'UG',host:'www.betpawa.ug',path:'/casino/game/3187'},
 {market:'ZM',host:'www.betpawa.co.zm',path:'/aviator-crash-game'},
 {market:'SL',host:'sl.betpawa.com',path:'/casino/game/aviator'},
 {market:'MW',host:'betpawa.mw',path:'/casino'},
 {market:'CG',host:'cg.betpawa.com',path:'/casino?gameId=aviator'},
 {market:'KE',host:'www.betpawa.co.ke',path:'/casino'},
 {market:'GH',host:'www.betpawa.com.gh',path:'/casino'},
 {market:'TZ',host:'www.betpawa.co.tz',path:'/casino'},
] as const;
export const SPRIBE_DEMO_URL='https://demo.spribe.io/launch/aviator?currency=USD&lang=EN';
export type BetpawaSource={operator:'betpawa';market:string;dataset:string;kind:'live'|'demo';title:string;url:string;catalogueEvidence:'user-supplied-unverified';tier3:'informational-only';historyRecipe:null};
export function betpawaSource(input:string):BetpawaSource|null{
 let url:URL;try{url=new URL(input)}catch{return null}
 if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
 if(url.hostname==='demo.spribe.io'&&url.pathname==='/launch/aviator')return{operator:'betpawa',market:'DEMO',dataset:'betpawa-demo',kind:'demo',title:'betpawa-demo',url:url.href,catalogueEvidence:'user-supplied-unverified',tier3:'informational-only',historyRecipe:null};
 const market=BETPAWA_MARKETS.find(m=>m.host===url.hostname);if(!market)return null;
 // An explicitly supplied API endpoint still uses generic safe JSON detection.
 if(!['/','/casino','/casino/','/casino/game/3187','/casino/game/aviator','/aviator-crash-game','/casino/category/crash'].includes(url.pathname))return null;
 return{operator:'betpawa',market:market.market,dataset:`betpawa-live-${market.market.toLowerCase()}`,kind:'live',title:`betPawa ${market.market}`,url:url.href,catalogueEvidence:'user-supplied-unverified',tier3:'informational-only',historyRecipe:null};
}
