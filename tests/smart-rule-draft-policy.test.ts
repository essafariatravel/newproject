import {describe,it,expect} from "vitest";
import {SMART_DRAFT_LIMITS,smartDraftsEnabled,draftFactsSchema,validateDraftFacts,draftBudget,draftMimeAllowed,sameDraftFacts,mayReconfirmSelection,pinnedPolicyAvailable} from "@/lib/smart-rule-draft-policy";
import type {RuleRequirement} from "@/lib/application-rules";
const r:RuleRequirement={code:"DOC-REL",owner:"guardian",section:"primary",required:true};
describe("Smart rule draft policy",()=>{
 it("is off by default and cannot be enabled in production or wrong schema",()=>{const env={VERCEL_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview",SMART_RULES_DRAFTS_ENABLED:"true"};expect(smartDraftsEnabled(env)).toBe(true);expect(smartDraftsEnabled({...env,VERCEL_ENV:"production",DATABASE_SCHEMA:"visa_os"})).toBe(false);expect(smartDraftsEnabled({...env,DATABASE_SCHEMA:"visa_os"})).toBe(false);expect(smartDraftsEnabled({})).toBe(false)});
 it("rejects client supplied age, creation timestamp, owner and unknown fields",()=>{for(const extra of [{createdOn:"2026-01-01"},{age:20},{agencyId:"other"},{minor:false}])expect(draftFactsSchema.safeParse({...extra,dateOfBirth:"2010-01-01"}).success).toBe(false)});
 it("requires a valid civil birthday and rejects future dates",()=>{expect(()=>validateDraftFacts({dateOfBirth:"2026-02-30"},"2026-12-15")).toThrow();expect(()=>validateDraftFacts({dateOfBirth:"2027-01-01"},"2026-12-15")).toThrow()});
 it("drops unnecessary minor facts for adults",()=>{expect(validateDraftFacts({dateOfBirth:"2000-01-01",guardian:"father",schooling:"yes"},"2026-12-15")).toEqual({dateOfBirth:"2000-01-01"})});
 it("is sensitive to member changes, not JSON key order",()=>{expect(sameDraftFacts({schooling:"no",guardian:"father"},{guardian:"father",schooling:"no"})).toBe(true);expect(sameDraftFacts({guardian:"father"},{guardian:"mother"})).toBe(false)});
 it("allows five travellers within bounded bytes and supports 65 required slots",()=>{expect(SMART_DRAFT_LIMITS.members).toBe(5);expect(draftBudget(65,24*1024*1024)).toBe(true);expect(draftBudget(66,1)).toBe(false);expect(draftBudget(1,24*1024*1024+1)).toBe(false);expect(draftBudget(-1,0)).toBe(false)});
 it("restricts minor documents while preserving main document format compatibility",()=>{expect(draftMimeAllowed({...r,section:"minor"},"application/pdf")).toBe(true);expect(draftMimeAllowed({...r,section:"minor"},"image/webp")).toBe(false);expect(draftMimeAllowed(r,"image/webp")).toBe(true)});
 it("never reconfirms a changed guardian or owner",()=>{expect(mayReconfirmSelection({owner:"guardian",guardian:"father"},r,{guardian:"father"})).toBe(true);expect(mayReconfirmSelection({owner:"guardian",guardian:"father"},r,{guardian:"mother"})).toBe(false);expect(mayReconfirmSelection({owner:"traveller"},r,{guardian:"father"})).toBe(false)});
 it("fails closed when pinned policy version is unavailable",()=>{expect(pinnedPolicyAvailable("china-minor-v1")).toBe(true);expect(pinnedPolicyAvailable("unknown")).toBe(false)});
});
