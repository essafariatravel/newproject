// Registration records an intention, never an active marketing authorization.
export const REGISTRATION_MARKETING_EVENT="MARKETING_REGISTRATION_PREFERENCE";
export const ONBOARDING_VERSION="marketing-onboarding-2026-12-05-v1";
export const ONBOARDING_COOKIE="evos_marketing_onboarding_later";
export const ONBOARDING_SNOOZE_SECONDS=30*24*60*60;
export const REGISTRATION_CHOICES=["none","daily","weekly","monthly"] as const;
export type RegistrationMarketingChoice=typeof REGISTRATION_CHOICES[number];
export function parseRegistrationMarketingChoice(value:unknown):RegistrationMarketingChoice|null{
 return typeof value==="string"&&(REGISTRATION_CHOICES as readonly string[]).includes(value)?value as RegistrationMarketingChoice:null;
}
export function readPendingChoice(meta:Record<string,unknown>|null|undefined,emailHash:string|null):RegistrationMarketingChoice|null{
 if(!emailHash||!meta||meta.version!==ONBOARDING_VERSION||meta.emailHash!==emailHash||meta.source!=="public_registration_intention")return null;
 return parseRegistrationMarketingChoice(meta.frequency);
}
export function onboardingScope(userId:string,agencyId:string){return userId+":"+agencyId}
export function shouldInviteMarketing(input:{status:string;pending:RegistrationMarketingChoice|null;snoozed:boolean;editable:boolean;validAddress:boolean}):boolean{
 return input.editable&&input.validAddress&&input.status==="unknown"&&input.pending!=="none"&&!input.snoozed;
}
