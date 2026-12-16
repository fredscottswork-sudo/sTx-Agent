import {loadPublicLab,publicLabError} from '@/lib/public-lab/load';
export const runtime='nodejs';export const maxDuration=60;
export async function GET(){
 try{return Response.json(await loadPublicLab(),{headers:{'cache-control':'public, max-age=0, s-maxage=3600'}})}
 catch(error){return Response.json({code:publicLabError(error),error:'The public probability source could not be loaded or its completeness checks failed. No sample table has been substituted. Retry in one minute.'},{status:503,headers:{'cache-control':'no-store','retry-after':'60'}})}
}
