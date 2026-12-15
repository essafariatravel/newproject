import {CONSENT_VERSION,emailFingerprint,normalizedMarketingEmail,validToken} from "./marketing-preferences";
export const PHONE_CONSENT_SOURCE="owner_attested_phone" as const;

export function parsePhoneConsentAddresses(raw:unknown):string[]{
 if(typeof raw!=="string"||raw.length>64000)throw Error("Invalid address list");
 const parts=raw.split(/[\r\n,;]+/).map(x=>x.trim()).filter(Boolean);
 if(!parts.length||parts.length>250)throw Error("Invalid address count");
 const normalized=parts.map(normalizedMarketingEmail);
 if(normalized.some(x=>!x))throw Error("Invalid address");
 return [...new Set(normalized as string[])];
}

export function phoneConsentDecision(input:{confirmed:boolean;active:boolean;approvedAddress:boolean;activeAdmin:boolean;legitimate:boolean;uniqueAddress:boolean;previousPreference:boolean;suppressed:boolean;registrationChoice:string|null;registrationChoiceInvalid:boolean}){
 return input.confirmed&&input.active&&input.approvedAddress&&input.activeAdmin&&input.legitimate&&input.uniqueAddress&&!input.previousPreference&&!input.suppressed&&!input.registrationChoiceInvalid&&(input.registrationChoice===null||input.registrationChoice==="daily");
}

export function phoneConsentMetadata(email:unknown,token:unknown,attestedAt:Date){
 const hash=emailFingerprint(email);
 if(!hash||!validToken(token)||!Number.isFinite(attestedAt.getTime()))throw Error("Invalid phone consent record");
 return {version:CONSENT_VERSION,emailHash:hash,frequency:"daily" as const,destinations:[],consent:true,unsubscribeToken:token,source:PHONE_CONSENT_SOURCE,attestedAt:attestedAt.toISOString(),attestationMethod:"telephone" as const};
}

export function validPhoneConsentProvenance(meta:Record<string,unknown>,createdAt:number,now:number){
 const at=typeof meta.attestedAt==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(meta.attestedAt)?Date.parse(meta.attestedAt):NaN;
 return meta.source===PHONE_CONSENT_SOURCE&&meta.attestationMethod==="telephone"&&Number.isFinite(createdAt)&&Number.isFinite(now)&&Number.isFinite(at)&&at>=createdAt&&at<=now;
}

// Campaign locale only. The portal's existing three-language UI is unchanged.
export function marketingCampaignLocale(locale:unknown):"fr"|"ar"{return locale==="ar"?"ar":"fr"}
