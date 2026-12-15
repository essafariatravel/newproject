import {describe,it,expect} from "vitest";
import {validateSubmissionRoster} from "@/lib/smart-rule-submission-policy";
import {smartSubmissionEnabled,validateDraftFacts,sameDraftFacts} from "@/lib/smart-rule-draft-policy";
const facts={fullName:"Synthetic Traveller",nationality:"DZ",passportNumber:"123456789",passportExpiry:"2028-01-01",dateOfBirth:"2014-01-01"};
const today="2026-12-15";
describe("Smart submission identity and release gates",()=>{
 it("requires both opt-in flags, isolated schema and database storage",()=>{const env={VERCEL_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview",SMART_RULES_DRAFTS_ENABLED:"true",SMART_RULES_SUBMISSION_ENABLED:"true",STORAGE_PROVIDER:"db"};expect(smartSubmissionEnabled(env)).toBe(true);expect(smartSubmissionEnabled({...env,STORAGE_PROVIDER:"supabase"})).toBe(false);expect(smartSubmissionEnabled({...env,VERCEL_ENV:"production"})).toBe(false);expect(smartSubmissionEnabled({...env,SMART_RULES_SUBMISSION_ENABLED:"false"})).toBe(false)});
 it("requires passport identity and validity for every member",()=>{expect(validateSubmissionRoster([{id:"one",facts}],today)?.[0]?.passportNumber).toBe("123456789");expect(validateSubmissionRoster([{id:"one",facts:{...facts,passportNumber:""}}],today)).toBeNull();expect(validateSubmissionRoster([{id:"one",facts:{...facts,passportExpiry:"2026-12-31"}}],today)).toBeNull()});
 it("rejects duplicate identities in a group",()=>{expect(validateSubmissionRoster([{id:"one",facts},{id:"two",facts}],today)).toBeNull()});
 it("retains adult identity and drops unneeded guardian facts",()=>{expect(validateDraftFacts({...facts,dateOfBirth:"1990-01-01",guardian:"father"},today)).toEqual({...facts,dateOfBirth:"1990-01-01"})});
 it("invalidates stale selections when identity changes",()=>{expect(sameDraftFacts(facts,{...facts,passportNumber:"987654321"})).toBe(false)});
});
