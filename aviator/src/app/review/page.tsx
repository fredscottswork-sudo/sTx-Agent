import {CaptureReviewPanel} from '@/components/capture-review';
import {PageHeading} from '@/components/common';
export default function ReviewPage(){return <><PageHeading eyebrow="COMPLETED ROUND DATA" title="Verify your own records" description="A usable offline data path while live collection is unavailable. Local seed consistency checks do not attest source authenticity."/><CaptureReviewPanel/></>}
