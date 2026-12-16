import {beforeEach,describe,it,expect,vi} from 'vitest';
const mock=vi.hoisted(()=>({serverDb:vi.fn(),user:vi.fn(),rpc:vi.fn(),fetch:vi.fn()}));
vi.mock('../src/lib/supabase/server',()=>({serverDb:mock.serverDb}));
vi.mock('../src/lib/connections/network',()=>({publicFetch:mock.fetch}));
import {POST} from '../src/app/api/setup/openrouter/route';
const tenant='11111111-1111-4111-8111-111111111111';
function req(body:unknown,origin='https://app.example'){return new Request('https://app.example/api/setup/openrouter',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})}
describe('quick provider setup route',()=>{
 beforeEach(()=>{vi.resetAllMocks();mock.serverDb.mockResolvedValue({auth:{getUser:mock.user},rpc:mock.rpc});mock.user.mockResolvedValue({data:{user:{id:'fixture'}}});mock.rpc.mockResolvedValue({error:null})});
 it('rejects cross-origin and unsigned requests before touching a key',async()=>{expect((await POST(req({},'https://evil.example'))).status).toBe(403);mock.user.mockResolvedValue({data:{user:null}});expect((await POST(req({tenant,key:'TEST_ONLY_KEY'}))).status).toBe(401);expect(mock.fetch).not.toHaveBeenCalled()});
 it('rejects malformed or oversized input',async()=>{expect((await POST(req({tenant,key:'short'}))).status).toBe(400);expect((await POST(req({tenant,key:'x'.repeat(11000)}))).status).toBe(413);expect(mock.fetch).not.toHaveBeenCalled()});
 it('honors the membership and rate-limit gate before network calls',async()=>{mock.rpc.mockResolvedValue({error:{}});expect((await POST(req({tenant,key:'TEST_ONLY_KEY'}))).status).toBe(429);expect(mock.fetch).not.toHaveBeenCalled()});
 it('does not save rejected keys or echo provider bodies',async()=>{mock.fetch.mockResolvedValue({status:401,text:()=> 'TEST_ONLY_KEY'});const response=await POST(req({tenant,key:'TEST_ONLY_KEY'}));expect(response.status).toBe(400);expect(await response.text()).not.toContain('TEST_ONLY_KEY');expect(mock.rpc).not.toHaveBeenCalledWith('setup_openrouter',expect.anything())});
 it('checks key metadata, chooses free text and saves atomically without any completion call',async()=>{mock.fetch.mockResolvedValueOnce({status:200}).mockResolvedValueOnce({status:200,text:()=>JSON.stringify({data:[{id:'openrouter/free',pricing:{prompt:'0',completion:'0'}}]})});const response=await POST(req({tenant,key:'TEST_ONLY_KEY'}));expect(response.status).toBe(200);expect(mock.fetch.mock.calls.map(c=>c[0])).toEqual(['https://openrouter.ai/api/v1/auth/key','https://openrouter.ai/api/v1/models']);expect(mock.rpc).toHaveBeenCalledWith('setup_openrouter',{t:tenant,selected_model:'openrouter/free',secret:'TEST_ONLY_KEY'});expect(await response.text()).not.toContain('TEST_ONLY_KEY')});
 it('does not store a key when the catalog has no safe free text model',async()=>{mock.fetch.mockResolvedValueOnce({status:200}).mockResolvedValueOnce({status:200,text:()=>JSON.stringify({data:[]})});expect((await POST(req({tenant,key:'TEST_ONLY_KEY'}))).status).toBe(502);expect(mock.rpc).not.toHaveBeenCalledWith('setup_openrouter',expect.anything())});
});
