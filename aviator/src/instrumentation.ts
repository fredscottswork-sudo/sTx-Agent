import * as Sentry from '@sentry/nextjs';
export async function register(){if(process.env.NEXT_PUBLIC_SENTRY_DSN)Sentry.init({dsn:process.env.NEXT_PUBLIC_SENTRY_DSN,tracesSampleRate:.1,sendDefaultPii:false,beforeSend(event){delete event.request?.cookies;return event}})}
export const onRequestError=Sentry.captureRequestError;
