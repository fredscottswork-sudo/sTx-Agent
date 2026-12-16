import {z} from 'zod';
import {digest,crashFromHash} from '../domain/verifier';
import {deterministic,type DeterminismTier,type Forecast} from '../domain/engine';
const inputSchema=z.object({
 vector:z.enum(['D1','D2','D3','D4','D6','D7']),scope:z.literal('authorized-fixture'),variant:z.enum(['spribe','studio']),
 round_id:z.string().min(1),commitment:z.string().regex(/^[a-f\d]{64}$/i),server:z.string().min(1).max(4096),
 clients:z.tuple([z.string().min(1).max(4096),z.string().min(1).max(4096),z.string().min(1).max(4096)]),
 // Same monotonic clock; every input must precede the decision boundary.
 commitment_at:z.number().finite().nonnegative(),server_at:z.number().finite().nonnegative(),clients_at:z.tuple([z.number().finite().nonnegative(),z.number().finite().nonnegative(),z.number().finite().nonnegative()]),decision_at:z.number().finite().nonnegative(),
}).strict();
/** Exact replay on fixtures only. Not a trusted live signal or a betting contract. */
export async function exactFixture(raw:unknown):Promise<Forecast&{scope:'authorized-fixture';live_eligible:false;round_id:string}>{
 const d=inputSchema.parse(raw);
 if(d.commitment_at>d.server_at||Math.max(d.server_at,...d.clients_at)>=d.decision_at)throw new Error('Complete inputs were not available before the decision');
 if(await digest('SHA-256',d.server)!==d.commitment.toLowerCase())throw new Error('Commitment mismatch');
 const joined=d.variant==='spribe'?d.server+d.clients.join(''):d.clients.join('')+d.server;
 const crash=crashFromHash(await digest('SHA-512',joined),d.variant);
 return{...deterministic(crash,'Exact complete-input fixture replay; not independent live attestation'),determinism_tier:d.vector as DeterminismTier,exact_multiplier:crash,numeric_confidence:1,scope:'authorized-fixture',live_eligible:false,round_id:d.round_id};
}
