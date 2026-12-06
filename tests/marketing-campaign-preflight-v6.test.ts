import {describe,it,expect} from "vitest";
import {campaignPreflight,type Candidate,type CampaignEvidence} from "@/lib/marketing-campaign-preflight-v6";
import {emailFingerprint,CONSENT_VERSION} from "@/lib/marketing-preferences";
import type {Source} from "@/lib/marketing-preferences";
import type {NativeLegacyCoverage} from "@/lib/marketing-native-scope-v62";
const now=new Date("2026-12-06T13:00:00Z"),email="agency@example.com",h=emailFingerprint(email)!;
const candidate:Candidate={agencyId:"a",email,createdAt:"2026-12-01T00:00:00Z",active:true,approved:true,legitimate:true,activeAgencyAdmin:true,duplicateAddress:false,legacyOptOut:false,preference:{version:CONSENT_VERSION,consent:true,emailHash:h,frequency:"daily",unsubscribeToken:"a".repeat(64),destinations:["VN"],source:"agency_admin_explicit"}};
const snapshot=(source:Source)=>({source,mode:"verified_provider" as const,complete:true,observedAt:now.toISOString(),hashes:[]});
const evidence:CampaignEvidence={now,officialMailboxVerified:true,registryComplete:true,historicalHashes:[],snapshots:{GMAIL:snapshot("GMAIL"),MAILSUITE:snapshot("MAILSUITE")},history:{complete:true,observedAt:now.toISOString(),coveredFrom:"2026-11-01T00:00:00Z",records:[]},catalogueVerified:true,contentVerified:true,destination:"VN",relevant:true,pendingBatch:[]};
const check=(c:Partial<Candidate>={},e:Partial<CampaignEvidence>={})=>campaignPreflight({...candidate,...c},{...evidence,...e});
describe("V6 individual campaign preflight",()=>{
 it("passes only with every synthetic verified gate",()=>expect(check()).toEqual({allowed:true,reason:"eligible"}));
 it("never accepts missing provider, incomplete registry or stale history",()=>{
  expect(check({}, {snapshots:{GMAIL:snapshot("GMAIL")}}).allowed).toBe(false);
  expect(check({}, {registryComplete:false}).allowed).toBe(false);
  expect(check({}, {history:{...evidence.history,observedAt:"2026-12-06T12:44:00Z"}}).allowed).toBe(false);
 });
 it("rejects invalid agencies, duplicates and legacy or hashed opt-outs",()=>{
  for(const c of [{duplicateAddress:true},{approved:false},{activeAgencyAdmin:false},{legitimate:false},{legacyOptOut:true}])expect(check(c).allowed).toBe(false);
  expect(check({}, {historicalHashes:[h]}).reason).toBe("suppressed");
 });
 it("requires latest valid preference, address, token and explicit provenance",()=>{
  for(const p of [{source:"unknown"},{emailHash:"b".repeat(64)},{consent:false},{unsubscribeToken:"bad"},{destinations:["oops"]}])expect(check({preference:{...candidate.preference,...p}}).reason).toBe("consent_invalid");
 });
 it("checks exact owner cohort cutoff and attestation",()=>{
  const preference={...candidate.preference,source:"owner_attested_existing_cohort",attestationDate:"2026-12-05",cohortCutoff:"2026-12-05T17:01:48.174065Z"};
  expect(check({preference}).allowed).toBe(true);
  expect(check({preference,createdAt:"2026-12-05T17:01:48.175Z"}).allowed).toBe(false);
  expect(check({preference:{...preference,attestationDate:"2026-12-06"}}).allowed).toBe(false);
 });
 it("enforces destination relevance and content qualification",()=>{
  expect(check({}, {destination:"OM"}).reason).toBe("destination_mismatch");
  expect(check({}, {relevant:false}).reason).toBe("irrelevant");
  expect(check({}, {contentVerified:false}).allowed).toBe(false);
 });
 it("counts local day, same address and same agency across campaigns",()=>{
  const send={agencyId:"other",emailHash:h,sentAt:"2026-12-05T23:00:00Z",state:"sent" as const};
  expect(check({}, {pendingBatch:[send]}).reason).toBe("frequency_limit");
  expect(check({}, {pendingBatch:[{...send,agencyId:"a",emailHash:"b".repeat(64)}]}).reason).toBe("frequency_limit");
  expect(check({}, {pendingBatch:[{...send,sentAt:"2026-12-05T22:59:59Z"}]}).allowed).toBe(true);
 });
 it("holds uncertain attempts and respects conservative weekly/monthly windows",()=>{
  const send={agencyId:"a",emailHash:h,sentAt:"2026-12-01T13:00:00Z",state:"sent" as const};
  expect(check({}, {pendingBatch:[{...send,state:"uncertain"}]}).reason).toBe("uncertain_send");
  for(const frequency of ["weekly","monthly"])expect(check({preference:{...candidate.preference,frequency}},{history:{...evidence.history,records:[send]}}).reason).toBe("frequency_limit");
 });
});

describe("V6.2 scoped native campaign",()=>{
 const proof:NativeLegacyCoverage={agencyId:"a",emailHash:h,observedAt:now.toISOString(),cutoverAt:"2026-12-06T12:00:00Z",scopeComplete:true,historicalExclusionsPreserved:true,nativeOnlyVerified:true,allHistoricalIdentitiesCovered:true,mode:"never_exposed",neverReceivedLegacyLink:true};
 const native={snapshots:{GMAIL:snapshot("GMAIL")},nativeLegacyCoverage:proof};
 it("allows native-only delivery for positively qualified scope",()=>expect(check({},native).allowed).toBe(true));
 it("does not bypass Gmail, historic suppression, opt-out, duplicate or consent",()=>{
 expect(check({}, {...native,snapshots:{}}).allowed).toBe(false);
 expect(check({}, {...native,historicalHashes:[h]}).reason).toBe("suppressed");
 expect(check({legacyOptOut:true},native).reason).toBe("suppressed");
 expect(check({duplicateAddress:true},native).allowed).toBe(false);
 expect(check({preference:null},native).allowed).toBe(false);
 expect(check({}, {...native,historicalHashes:["bad"]}).allowed).toBe(false);
 });
 it("never ignores a known Mailsuite suppression even when snapshot is stale",()=>expect(check({}, {...native,snapshots:{...native.snapshots,MAILSUITE:{...snapshot("MAILSUITE"),observedAt:"2026-12-05T00:00:00Z",hashes:[h]}}}).reason).toBe("suppressed"));
 it("still blocks legacy recipients and unknown scope",()=>expect(check({}, {snapshots:{GMAIL:snapshot("GMAIL")}}).allowed).toBe(false));
});
