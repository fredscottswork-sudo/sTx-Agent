export const AUTH_DESTINATIONS=['/setup','/test','/account/password'] as const;
export function safeAuthNext(value:string|null|undefined):string{return AUTH_DESTINATIONS.some(p=>p===value)?value!:'/setup'}
export function authEmailRedirect(origin:string,next='/setup'):string{
 const base=new URL(origin);if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['localhost','127.0.0.1'].includes(base.hostname)))throw new Error('Use the secure deployed app to request an email link.');
 const url=new URL('/auth/callback',base.origin);url.searchParams.set('next',safeAuthNext(next));return url.href;
}
export function authMessage(code:string|undefined,fallback='Could not sign in. Please try again.'):string{
 if(code==='email_not_confirmed')return 'Please confirm your email first. Use Resend confirmation below for a fresh link.';
 if(code==='over_email_send_rate_limit'||code==='over_request_rate_limit')return 'Too many email requests. Wait a few minutes before requesting one new link.';
 if(code==='email_address_not_authorized')return 'The email service cannot deliver to this address yet. An administrator needs to enable email delivery.';
 if(code==='invalid_credentials')return 'Email or password is incorrect. You can reset your password below.';
 if(code==='otp_expired')return 'This email link has expired or was already used. Request a fresh link below.';
 return fallback;
}
