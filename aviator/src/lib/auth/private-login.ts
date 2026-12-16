/** Non-deliverable app identities. These never impersonate a real mailbox. */
export const PRIVATE_DOMAIN='accounts.stx.invalid';
export function privateLoginEmail(id:string):string|null{
 const value=id.trim().toLowerCase();
 if(/^stx-[a-f0-9]{24}$/.test(value))return `${value}@${PRIVATE_DOMAIN}`;
 if(new RegExp(`^stx-[a-f0-9]{24}@${PRIVATE_DOMAIN.replaceAll('.','\\.')}$`).test(value))return value;
 return null;
}
export function displayLogin(email:string):string{return privateLoginEmail(email)?email.split('@')[0]:email}
