import {AccountAccess} from '@/components/account-access';
import {PageHeading} from '@/components/common';
export default async function AuthHelp({searchParams}:{searchParams:Promise<{reason?:string}>}){
 const {reason}=await searchParams;
 const messages:Record<string,string>={expired:'This link expired or was already used. Request one fresh confirmation below.',missing:'This confirmation link is incomplete. Request a fresh one below.',browser:'Open the newest email in the same browser where you requested it. If it still fails, resend confirmation below.',workspace:'Your account was verified, but workspace setup failed. Sign in again to retry.',unavailable:'The account service is temporarily unavailable. Please retry shortly.'};
 return <><PageHeading eyebrow="ACCOUNT ACCESS" title="Let’s get you signed in" description="Old links may still point to the previous address. Request a new one here."/><AccountAccess message={messages[reason??'']??messages.expired}/></>;
}
