import {z} from 'zod';
import {rawRoundSchema} from '../ingestion/adapters';
import {verifyRound,digest} from '../domain/verifier';
const dataset=z.enum(['betpawa-demo','betpawa-live-ng','betpawa-live-ug','betpawa-live-zm','betpawa-live-sl','betpawa-live-mw','betpawa-live-cg','betpawa-live-ke','betpawa-live-gh','betpawa-live-tz']);
const timestamp=z.iso.datetime({offset:true});
export const postroundExportSchema=z.object({dataset,rounds:z.array(rawRoundSchema.extend({dataset,ended_at:timestamp,revealed_at:timestamp,captured_at:timestamp,combined_sha512:z.string().regex(/^[a-f\d]{128}$/i).optional()})).max(10000)});
export async function diagnosePostround(input:unknown){
 const parsed=postroundExportSchema.safeParse(input);if(!parsed.success)throw new Error('Invalid post-round export. Complete source evidence and explicit end/reveal/capture timestamps are required.');
 const data=parsed.data;
 if(data.rounds.some(r=>r.dataset!==data.dataset))throw new Error('Mixed demo/live/market datasets are not allowed.');
 const numbers=new Set<string>();for(const r of data.rounds){if(numbers.has(r.round_no))throw new Error('Duplicate round identities in export.');numbers.add(r.round_no)}
 const sorted=[...data.rounds].sort((a,b)=>Date.parse(a.ended_at)-Date.parse(b.ended_at));
 let verified=0,quarantined=0,invalidChronology=0,combinedHashMismatches=0,uniqueSeeds=0,reused=0,adjacentPairs=0,unknownAdjacency=0,forwardLinks=0,reverseLinks=0;
 const seenSeeds=new Set<string>(),lengths:Record<string,number>={},alphabets={hex:0,alphanumeric:0,other:0};const characters=new Map<string,number>();
 let constantCharacterSeeds=0,non40CharacterSeeds=0;
 let previous:{round_no:string;server_seed:string;commitment:string;ended_at:string}|null=null;
 for(const row of sorted){
  const chronology=Date.parse(row.ended_at)<=Date.parse(row.revealed_at)&&Date.parse(row.revealed_at)<=Date.parse(row.captured_at)&&Date.parse(row.round_ts)<=Date.parse(row.ended_at);
  if(!chronology){invalidChronology++;previous=null;continue}
  const result=await verifyRound({server:row.server_seed,clients:row.client_seeds},row.commitment,row.crash,'spribe');
  const combinedOk=!row.combined_sha512||row.combined_sha512.toLowerCase()===result.hash;
  if(!combinedOk)combinedHashMismatches++;
  if(!result.verified||result.crash!==row.crash||!combinedOk){quarantined++;previous=null;continue}
  verified++;const seed=row.server_seed;
  if(seenSeeds.has(seed))reused++;else{uniqueSeeds++;seenSeeds.add(seed)}
  lengths[String([...seed].length)]=(lengths[String([...seed].length)]??0)+1;
  alphabets[/^[a-f\d]+$/i.test(seed)?'hex':/^[a-z\d]+$/i.test(seed)?'alphanumeric':'other']++;
  for(const char of seed)characters.set(char,(characters.get(char)??0)+1);
  if(new Set(seed).size<=1)constantCharacterSeeds++;
  if([...seed].length!==40)non40CharacterSeeds++;
  if(previous){
   const consecutive=/^\d{1,30}$/.test(previous.round_no)&&/^\d{1,30}$/.test(row.round_no)&&BigInt(row.round_no)===BigInt(previous.round_no)+1n&&Date.parse(previous.ended_at)<Date.parse(row.ended_at);
   if(consecutive){adjacentPairs++;if(await digest('SHA-256',previous.server_seed)===seed)forwardLinks++;if(row.commitment.toLowerCase()===previous.server_seed)reverseLinks++}else unknownAdjacency++;
  }
  previous={round_no:row.round_no,server_seed:seed,commitment:row.commitment,ended_at:row.ended_at};
 }
 const totalCharacters=[...characters.values()].reduce((a,b)=>a+b,0);
 const empiricalCharEntropy=totalCharacters?-([...characters.values()].reduce((sum,n)=>{const p=n/totalCharacters;return sum+p*Math.log2(p)},0)):null;
 const hasData=verified>0;
 return{
  schema_version:1,dataset:data.dataset,source:'user-supplied-post-round-export',provenance:'Declared timestamps are not independent capture attestations.',
  A:{status:'NOT_TESTED',reason:'Offline revealed-round data cannot establish whether any current/next-round seed was exposed. No live endpoint testing or secret recovery was performed.',deterministic:false},
  B:{status:hasData?'MEASURED_ON_EXPORT':'NO_VERIFIED_DATA',verified_rounds:verified,unique_server_seeds:hasData?uniqueSeeds:null,reused_server_seed_occurrences:hasData?reused:null,consecutive_numeric_id_pairs:adjacentPairs,unknown_adjacency_pairs:unknownAdjacency,sha256_seed_n_equals_seed_next:hasData?forwardLinks:null,sha256_seed_next_equals_seed_n:hasData?reverseLinks:null,conclusion:!hasData?'No source data to analyze.':adjacentPairs?'Only measured pairs are covered; reuse/chain links alone do not reveal full next-round inputs.':'No confirmed consecutive numeric IDs; no chain-continuity conclusion.'},
  C:{status:hasData?'DESCRIPTIVE_ONLY':'NO_VERIFIED_DATA',length_histogram:lengths,alphabet_class_counts:alphabets,observed_distinct_characters:characters.size,empirical_character_entropy_bits:empiricalCharEntropy,constant_character_seeds:hasData?constantCharacterSeeds:null,non_40_character_seeds:hasData?non40CharacterSeeds:null,reference_length:{value:40,evidence:'user-supplied-unverified'},effective_seed_entropy_bits:null,conclusion:'Encoding/character frequencies do not measure generator entropy or establish seed recoverability. No brute-force candidates are generated.'},
  D:{status:'NOT_TESTED',requests_sent:0,reason:'No rate-limit/bot-check probing. Runtime honors access restrictions and bounded Retry-After cooldowns.'},
  coverage:{exported:data.rounds.length,verified,quarantined,invalid_chronology:invalidChronology,combined_sha512_mismatches:combinedHashMismatches},
  tier3:'INFORMATIONAL_ONLY',activation:'NONE',contains_raw_seeds:false
 };
}
