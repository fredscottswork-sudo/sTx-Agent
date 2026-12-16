import {PageHeading} from '@/components/common';
import {PublicLab} from '@/components/public-lab';
import {loadPublicLab,publicLabError} from '@/lib/public-lab/load';
export const dynamic='force-dynamic';export const maxDuration=60;
export default async function LabPage(){let report=null,error='';try{report=await loadPublicLab()}catch(e){error=`Public source unavailable: ${publicLabError(e)}. No demo data was substituted. Retry later.`}return <><PageHeading eyebrow="KEYLESS PUBLIC SOURCE" title="No-AI probability test lab" description="A configured public-data integration for testing probabilities and verification math. Separate from live casino collection."/><PublicLab initialReport={report} initialError={error}/></>}
