import { createHash, randomBytes } from "node:crypto";
export const MARKETING_ENTITY="marketing_preferences";
export const PREFERENCE_EVENT="MARKETING_PREFERENCE_SAVED";
export const SUPPRESSION_EVENT="MARKETING_EMAIL_SUPPRESSED";
export const SUPPRESSION_SYNC="MARKETING_SUPPRESSION_SYNC";
export const HISTORY_EVENT="MARKETING_CAMPAIGN_RECORDED";
export const CONSENT_VERSION="marketing-2026-12-05-v1";
export const FREQUENCIES=["none","daily","weekly","monthly"] as const;
export type Frequency=typeof FREQUENCIES[number];
export const SOURCES=["MAILSUITE","GMAIL"] as const;
export type Source=typeof SOURCES[number];
export function normalizedMarketingEmail(v:unknown):string|null {
 if(typeof v!=="string")return null;
 const s=v.trim().toLowerCase();
 return s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)?s:null;
}
export function emailFingerprint(v:unknown):string|null {
 const s=normalizedMarketingEmail(v);
 return s?createHash("sha256").update(s,"utf8").digest("hex"):null;
}
export function newUnsubscribeToken(){return randomBytes(32).toString("hex")}
export function validToken(v:unknown):v is string{return typeof v==="string"&&/^[a-f0-9]{64}$/.test(v)}
export function cleanMarketingPreference(f:unknown,consent:unknown,destinations:unknown[]):{frequency:Frequency;destinations:string[]} {
 if(typeof f!=="string"||!(FREQUENCIES as readonly string[]).includes(f))throw Error("Invalid frequency");
 if(f!=="none"&&consent!=="on")throw Error("Explicit consent required");
 if(destinations.length>60||destinations.some(d=>typeof d!=="string"||!/^[A-Z]{2}$/.test(d)))throw Error("Invalid destinations");
 return {frequency:f as Frequency,destinations:[...new Set(destinations as string[])].sort()};
}
export type PreferenceStatus="unknown"|"declined"|"consented"|"suppressed";
export function preferenceState(meta:Record<string,unknown>|null|undefined,email:unknown,blocked:boolean){
 const hash=emailFingerprint(email);
 const empty={status:"unknown" as PreferenceStatus,frequency:"none" as Frequency,destinations:[] as string[],unsubscribeToken:null as string|null};
 if(blocked)return {...empty,status:"suppressed" as PreferenceStatus};
 if(!hash||!meta||meta.version!==CONSENT_VERSION||meta.emailHash!==hash)return empty;
 if(meta.frequency==="none")return {...empty,status:"declined" as PreferenceStatus};
 if(!["daily","weekly","monthly"].includes(String(meta.frequency))||meta.consent!==true||!validToken(meta.unsubscribeToken))return empty;
 return {status:"consented" as PreferenceStatus,frequency:meta.frequency as Frequency,destinations:Array.isArray(meta.destinations)?meta.destinations.filter((v):v is string=>typeof v==="string"&&/^[A-Z]{2}$/.test(v)):[],unsubscribeToken:meta.unsubscribeToken};
}
export function parseSuppressionList(raw:unknown):string[]{
 if(typeof raw!=="string"||raw.length>250000)throw Error("Invalid list");
 const lines=raw.split(/[\r\n,;]+/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>5000)throw Error("Too many rows");
 const hashes=lines.map(emailFingerprint);
 if(hashes.some(x=>!x))throw Error("Invalid email");
 return [...new Set(hashes as string[])];
}
export type HistoryEntry={email:string;messageId:string;sentAt:string;campaign:string;productId?:string};
export function parseMarketingHistory(raw:unknown,now:Date):HistoryEntry[]{
 if(typeof raw!=="string"||raw.length>500000)throw Error("Invalid history");
 const rows:unknown=JSON.parse(raw);
 if(!Array.isArray(rows)||rows.length===0||rows.length>500)throw Error("Invalid row count");
 const ids=new Set<string>();
 return rows.map(e=>{
  if(!e||typeof e!=="object")throw Error("Invalid row");
  const email=normalizedMarketingEmail(e.email);
  const id=typeof e.messageId==="string"?e.messageId.toLowerCase():"";
  const ms=typeof e.sentAt==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(e.sentAt)?Date.parse(e.sentAt):NaN;
  const campaign=typeof e.campaign==="string"?e.campaign.trim():"";
  if(!email||!/^[a-f0-9]{12,64}$/.test(id)||ids.has(id)||!Number.isFinite(ms)||ms>now.getTime()||ms<Date.parse("2020-01-01T00:00:00Z")||!campaign||campaign.length>100||/[@\r\n]/.test(campaign))throw Error("Invalid row");
  const productId=e.productId===undefined||e.productId===null?undefined:typeof e.productId==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(e.productId)?e.productId.toLowerCase():null;
  if(productId===null)throw Error("Invalid product identifier");
  ids.add(id);return {email,messageId:id,sentAt:new Date(ms).toISOString(),campaign,...(productId?{productId}:{})};
 });
}
