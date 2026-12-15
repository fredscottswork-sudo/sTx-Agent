'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
export function Telemetry(){const path=usePathname();useEffect(()=>{
 const key=process.env.NEXT_PUBLIC_POSTHOG_KEY;if(!key)return;let live=true;
 void import('posthog-js').then(({default:posthog})=>{if(!live)return;if(!posthog.__loaded)posthog.init(key,{api_host:process.env.NEXT_PUBLIC_POSTHOG_HOST??'https://us.i.posthog.com',autocapture:false,capture_pageview:false,disable_session_recording:true,persistence:'memory',person_profiles:'identified_only'});posthog.capture('terminal_page_view',{path})});
 return()=>{live=false};
},[path]);return null}
