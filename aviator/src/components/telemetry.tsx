'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import posthog from 'posthog-js';
export function Telemetry(){const path=usePathname();useEffect(()=>{const key=process.env.NEXT_PUBLIC_POSTHOG_KEY;if(key&&!posthog.__loaded)posthog.init(key,{api_host:process.env.NEXT_PUBLIC_POSTHOG_HOST??'https://us.i.posthog.com',autocapture:false,capture_pageview:false,disable_session_recording:true,persistence:'memory',person_profiles:'identified_only'})},[]);useEffect(()=>{if(process.env.NEXT_PUBLIC_POSTHOG_KEY)posthog.capture('terminal_page_view',{path})},[path]);return null}
