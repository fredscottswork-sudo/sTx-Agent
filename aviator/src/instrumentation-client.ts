const enabled=Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN);
if(enabled)void import('@sentry/nextjs').then(Sentry=>Sentry.init({dsn:process.env.NEXT_PUBLIC_SENTRY_DSN,tracesSampleRate:.1,sendDefaultPii:false,replaysSessionSampleRate:0}));
export async function onRouterTransitionStart(href:string,navigationType:'push'|'replace'|'traverse'){
 if(enabled){const Sentry=await import('@sentry/nextjs');Sentry.captureRouterTransitionStart(href,navigationType)}
}
