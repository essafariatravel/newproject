import {emailFingerprint} from "./marketing-preferences";
import {SYNC_MAX_AGE_MS} from "./marketing-sync-v6";

/** A native campaign has no Mailsuite dependency only for a positively qualified
 * recipient scope. Empty search results, a new account or manual imports alone
 * never prove historical non-exposure. Inputs must come from trusted audit
 * adapters, not a form, client request, or inferred consent. */
type CommonCoverage={
 agencyId:string;emailHash:string;observedAt:string;cutoverAt:string;
 scopeComplete:true;historicalExclusionsPreserved:true;nativeOnlyVerified:true;
 allHistoricalIdentitiesCovered:true;
};
export type NativeLegacyCoverage=CommonCoverage & (
 {mode:"never_exposed";neverReceivedLegacyLink:true}
 | {mode:"legacy_continuity_verified";legacyWithdrawalsReachNative:true;legacyCoverageThroughCutover:true}
);
export function nativeLegacyQualified(input:{agencyId:string;email:unknown;now:Date;coverage?:NativeLegacyCoverage}):boolean{
 const c=input.coverage,h=emailFingerprint(input.email),now=input.now.getTime();
 if(!c||!h||!input.agencyId||c.agencyId!==input.agencyId||c.emailHash!==h)return false;
 const observed=Date.parse(c.observedAt),cutover=Date.parse(c.cutoverAt);
 if(!Number.isFinite(now)||!Number.isFinite(observed)||!Number.isFinite(cutover)||cutover>observed||observed>now||now-observed>SYNC_MAX_AGE_MS)return false;
 if(c.scopeComplete!==true||c.historicalExclusionsPreserved!==true||c.nativeOnlyVerified!==true||c.allHistoricalIdentitiesCovered!==true)return false;
 if(c.mode==="never_exposed")return c.neverReceivedLegacyLink===true;
 if(c.mode==="legacy_continuity_verified")return c.legacyWithdrawalsReachNative===true&&c.legacyCoverageThroughCutover===true;
 return false;
}
