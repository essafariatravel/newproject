import {emailFingerprint,preferenceState} from "./marketing-preferences";
import {validPhoneConsentProvenance} from "./marketing-phone-consent-v7";
import {suppressionPreflight,SYNC_MAX_AGE_MS,type SyncEvidence} from "./marketing-sync-v6";
import type {Source} from "./marketing-preferences";
import {nativeLegacyQualified,type NativeLegacyCoverage} from "./marketing-native-scope-v62";

const CUTOFF="2026-12-05T17:01:48.174065Z";
const DAY=86400000;
const hash=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const stamp=(s:unknown)=>typeof s==="string"?Date.parse(s):NaN;
const localDay=(ms:number)=>new Date(ms+3600000).toISOString().slice(0,10);
export type Candidate={
 agencyId:string; email:unknown; createdAt:string; active:boolean; approved:boolean;
 legitimate:boolean; activeAgencyAdmin:boolean; duplicateAddress:boolean;
 legacyOptOut:boolean; preference:Record<string,unknown>|null;
};
export type KnownSend={agencyId:string|null;emailHash:string;sentAt:string;state:"sent"|"uncertain"};
export type HistoryEvidence={complete:boolean;observedAt:string;coveredFrom:string;records:readonly KnownSend[]};
export type CampaignEvidence={now:Date;officialMailboxVerified:boolean;registryComplete:boolean;
 historicalHashes:readonly string[];snapshots:Partial<Record<Source,SyncEvidence>>;
 history:HistoryEvidence;catalogueVerified:boolean;contentVerified:boolean;
 nativeLegacyCoverage?:NativeLegacyCoverage;
 destination:string|null; relevant:boolean; pendingBatch:readonly KnownSend[]};
export type PreflightReason="eligible"|"global_unverified"|"agency_invalid"|"suppressed"|"consent_invalid"|"destination_mismatch"|"history_incomplete"|"frequency_limit"|"uncertain_send"|"irrelevant";
/** Pure final screening, no I/O, writes, tokens in outputs or sends.
 * Trusted server-side adapters must provide actual evidence, never user input.
 * Every candidate must be re-evaluated immediately before each delivery. */
export function campaignPreflight(c:Candidate,e:CampaignEvidence):{allowed:boolean;reason:PreflightReason}{
 const deny=(reason:PreflightReason)=>({allowed:false,reason});
 const now=e.now.getTime(),h=emailFingerprint(c.email);
 if(!Number.isFinite(now)||!e.officialMailboxVerified||!e.registryComplete||!e.catalogueVerified||!e.contentVerified)return deny("global_unverified");
 if(!c.agencyId||!h||!c.active||!c.approved||!c.legitimate||!c.activeAgencyAdmin||c.duplicateAddress)return deny("agency_invalid");
 if(c.legacyOptOut)return deny("suppressed");
 const suppression=suppressionPreflight({now:e.now,historicalHashes:e.historicalHashes,snapshots:e.snapshots,candidateEmail:c.email});
 if(!suppression.allowed){
  // Never override known exclusions or malformed historical data. Native mode
  // replaces ONLY the live Mailsuite requirement for proven non-exposure or
  // verified continuity. Gmail, portal consent and every other gate remain.
  if(suppression.reason==="suppressed")return deny("suppressed");
  if(suppression.reason!=="source_not_ready"||suppression.gmail!=="ready"||
     !nativeLegacyQualified({agencyId:c.agencyId,email:c.email,now:e.now,coverage:e.nativeLegacyCoverage}))return deny("global_unverified");
 }
 const m=c.preference,p=preferenceState(m,c.email,false);
 const created=stamp(c.createdAt);
 if(!Number.isFinite(created)||created>now||p.status!=="consented"||!m)return deny("consent_invalid");
 if(m.source!=="agency_admin_explicit"&&!(m.source==="owner_attested_existing_cohort"&&m.attestationDate==="2026-12-05"&&m.cohortCutoff===CUTOFF&&created<=Date.parse(CUTOFF))&&!validPhoneConsentProvenance(m,created,now))return deny("consent_invalid");
 if(!Array.isArray(m.destinations)||m.destinations.some(d=>typeof d!=="string"||!/^[A-Z]{2}$/.test(d)))return deny("consent_invalid");
 if(e.destination!==null&&(!/^[A-Z]{2}$/.test(e.destination)||(p.destinations.length>0&&!p.destinations.includes(e.destination))))return deny("destination_mismatch");
 if(!e.relevant)return deny("irrelevant");
 const start=p.frequency==="weekly"?now-7*DAY:p.frequency==="monthly"?now-31*DAY:Date.parse(localDay(now)+"T00:00:00+01:00");
 const observed=stamp(e.history.observedAt),from=stamp(e.history.coveredFrom);
 if(!e.history.complete||!Number.isFinite(observed)||observed>now||now-observed>SYNC_MAX_AGE_MS||!Number.isFinite(from)||from>start||!Array.isArray(e.history.records)||!Array.isArray(e.pendingBatch))return deny("history_incomplete");
 for(const r of [...e.history.records,...e.pendingBatch]){
  const sent=stamp(r.sentAt);
  if(!hash(r.emailHash)||!Number.isFinite(sent)||sent>now||!["sent","uncertain"].includes(r.state))return deny("history_incomplete");
  if(r.agencyId!==c.agencyId&&r.emailHash!==h)continue;
  if(r.state==="uncertain")return deny("uncertain_send");
  if(sent>=start||localDay(sent)===localDay(now))return deny("frequency_limit");
 }
 return {allowed:true,reason:"eligible"};
}
