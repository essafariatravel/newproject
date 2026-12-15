import {describe,it,expect} from "vitest";
import {planRuleDraft,type CatalogueRequirement,type RuleDraft} from "@/lib/application-rule-draft";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
import {missingMinorComplements,minorReminderCopy} from "@/lib/smart-rule-reminder-policy";
const base:CatalogueRequirement[]=["COD-PASS","DOC-ID-PHOTO","DOC-CRIMINAL-RECORD","DOC-EMPLOYMENT-OR-BUSINESS","DOC-REL"].map(code=>({code,required:true,documentTypeId:code,name:code,notes:null}));
const draft:RuleDraft={id:"draft",agencyId:"agency",createdOn:"2026-12-15",productCode:CHINA_FIRST_VISA_CODE,revision:0,members:[{id:"child",revision:0,facts:{dateOfBirth:"2014-01-01",guardian:"father",schooling:"yes",authorization:"joint",familySituation:"none"}},{id:"adult",revision:0,facts:{dateOfBirth:"1990-01-01"}}]};
describe("Minor draft reminder",()=>{
 it("counts only missing required minor supporting documents",()=>{expect(missingMinorComplements(planRuleDraft(draft,base,[]),false)).toBe(7)});
 it("does not notify when catalogue requires review",()=>{expect(missingMinorComplements(planRuleDraft(draft,base,[]),true)).toBe(0)});
 it("does not pressure users through blocked family or incomplete facts",()=>{const d={...draft,members:[{...draft.members[0]!,facts:{...draft.members[0]!.facts,familySituation:"divorce" as const}}]};expect(missingMinorComplements(planRuleDraft(d,base,[]),false)).toBe(0)});
 it("does not count waived or already received pieces",()=>{const p=planRuleDraft(draft,base,[{memberId:"child",code:"DOC-FAMILY-RECORD",owner:"family",identityRevision:0}],[{id:"w",memberId:"child",code:"DOC-SCHOOL-CERTIFICATE",memberRevision:0}]);expect(missingMinorComplements(p,false)).toBe(5)});
 it("has trilingual privacy-preserving reminder copy",()=>{for(const locale of ["fr","en","ar"] as const)expect(minorReminderCopy(locale,7).body).toContain("7")});
});
