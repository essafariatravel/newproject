import {describe,it,expect} from "vitest";
import {nativeLegacyQualified,type NativeLegacyCoverage} from "@/lib/marketing-native-scope-v62";
import {emailFingerprint} from "@/lib/marketing-preferences";
const now=new Date("2026-12-06T16:30:00Z"),email="agency@example.com";
const proof:NativeLegacyCoverage={agencyId:"a",emailHash:emailFingerprint(email)!,observedAt:now.toISOString(),cutoverAt:"2026-12-06T16:00:00Z",scopeComplete:true,historicalExclusionsPreserved:true,nativeOnlyVerified:true,allHistoricalIdentitiesCovered:true,mode:"never_exposed",neverReceivedLegacyLink:true};
const check=(coverage?:NativeLegacyCoverage)=>nativeLegacyQualified({agencyId:"a",email,now,coverage});
describe("V6.2 native legacy scope",()=>{
 it("accepts proven never-exposed scope",()=>expect(check(proof)).toBe(true));
 it("rejects missing, stale, future or mismatched scope",()=>{
  expect(check()).toBe(false);
  for(const p of [{agencyId:"b"},{emailHash:"b".repeat(64)},{observedAt:"2026-12-06T16:14:59Z"},{observedAt:"2026-12-06T16:31:00Z"},{cutoverAt:"2026-12-06T16:31:00Z"}])expect(check({...proof,...p})).toBe(false);
 });
 it("rejects any unverified coverage flag",()=>{
  for(const k of ["scopeComplete","historicalExclusionsPreserved","nativeOnlyVerified","allHistoricalIdentitiesCovered","neverReceivedLegacyLink"])expect(check({...proof,[k]:false} as unknown as NativeLegacyCoverage)).toBe(false);
 });
 it("requires legacy withdrawal continuity and complete cutover coverage",()=>{
  const p:NativeLegacyCoverage={...proof,mode:"legacy_continuity_verified",legacyWithdrawalsReachNative:true,legacyCoverageThroughCutover:true};
  expect(check(p)).toBe(true);
  expect(check({...p,legacyWithdrawalsReachNative:false} as unknown as NativeLegacyCoverage)).toBe(false);
  expect(check({...p,legacyCoverageThroughCutover:false} as unknown as NativeLegacyCoverage)).toBe(false);
 });
});
