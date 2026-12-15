import {describe,it,expect} from "vitest";
import {smartDraftsEnabled,smartSubmissionEnabled,smartAgencyAllowed} from "@/lib/smart-rule-draft-policy";
import {adultRouteAgeAccepted} from "@/lib/smart-rule-minor-entry";
describe("Production release gate and adult default",()=>{
 const prod={VERCEL_ENV:"production",DATABASE_SCHEMA:"visa_os",SMART_RULES_PRODUCTION_ENABLED:"true",SMART_RULES_DRAFTS_ENABLED:"true",SMART_RULES_SUBMISSION_ENABLED:"true",STORAGE_PROVIDER:"db"};
 it("requires explicit production flag and exact schema/provider",()=>{expect(smartSubmissionEnabled(prod)).toBe(true);expect(smartSubmissionEnabled({...prod,SMART_RULES_PRODUCTION_ENABLED:"false"})).toBe(false);expect(smartSubmissionEnabled({...prod,DATABASE_SCHEMA:"visa_os_preview"})).toBe(false);expect(smartSubmissionEnabled({...prod,STORAGE_PROVIDER:"supabase"})).toBe(false)});
 it("restricts Preview writes to the designated test account",()=>{const env={...prod,VERCEL_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview"};expect(smartAgencyAllowed({email:"test@test.com",agencyId:"fixture"},env)).toBe(true);expect(smartAgencyAllowed({email:"agency@example.com",agencyId:"other"},env)).toBe(false);expect(smartAgencyAllowed({email:"agency@example.com",agencyId:"other"},prod)).toBe(true);expect(smartAgencyAllowed({email:"test@test.com",agencyId:null},env)).toBe(false)});
 it("adult route requires valid age including exact eighteenth birthday",()=>{expect(adultRouteAgeAccepted("2008-12-15","2026-12-15")).toBe(true);expect(adultRouteAgeAccepted("2008-12-16","2026-12-15")).toBe(false);expect(adultRouteAgeAccepted("","2026-12-15")).toBe(false);expect(adultRouteAgeAccepted("2027-01-01","2026-12-15")).toBe(false)});
});
