import {it,expect} from 'vitest';
import {RestAdapter,verifyPayload} from '../src/lib/ingestion/adapters';
import {digest,crashFromHash} from '../src/lib/domain/verifier';
it('normalized adapter rejects missing fairness seeds',async()=>{await expect(verifyPayload({round_no:'1',crash:2},'spribe')).rejects.toThrow()});
it('ambiguous floor cannot auto-detect an operator variant',async()=>{
 let server='',crash=0;
 for(let n=0;n<1000;n++){server=String(n);const a=crashFromHash(await digest('SHA-512',server+'abc'));const b=crashFromHash(await digest('SHA-512','abc'+server),'studio');if(a===1&&b===1){crash=a;break}}
 expect(crash).toBe(1);const round={round_no:'1',crash,server_seed:server,client_seeds:['a','b','c'],round_ts:'2026-01-01T00:00:00Z',commitment:await digest('SHA-256',server)};
 expect((await verifyPayload(round,'auto')).status).toBe('unresolved');
});
it('REST fallback stops without leaking a polling timer',async()=>{
 const controller=new AbortController();const feed=new RestAdapter(async()=>[],1500);controller.abort();const out=[];for await(const row of feed.rounds(controller.signal))out.push(row);expect(out).toEqual([]);
});
