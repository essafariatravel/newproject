import {describe,it,expect} from "vitest";
import {planRuleDraft,type RuleDraft,type CatalogueRequirement} from "@/lib/application-rule-draft";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
import {applicableWaivers} from "@/lib/smart-rule-waiver-policy";
const base:CatalogueRequirement[]=["COD-PASS","DOC-ID-PHOTO","DOC-CRIMINAL-RECORD","DOC-EMPLOYMENT-OR-BUSINESS","DOC-REL"].map(code=>({code,required:true,documentTypeId:code,name:code,notes:null}));
const draft:RuleDraft={id:"test",agencyId:"test",createdOn:"2026-12-15",productCode:CHINA_FIRST_VISA_CODE,revision:1,members:[{id:"one",revision:1,facts:{dateOfBirth:"2014-01-01",guardian:"father",schooling:"yes",authorization:"joint",familySituation:"none"}}]};
const waiver={id:"w1",memberId:"one",code:"DOC-SCHOOL-CERTIFICATE",memberRevision:1};
describe("Staff conditional waivers",()=>{
 it("only exempts the matching current complementary slot",()=>{const p=planRuleDraft(draft,base,[],[waiver]);expect(p.members[0]?.waived).toEqual(["DOC-SCHOOL-CERTIFICATE"]);expect(p.members[0]?.missing).toHaveLength(11);expect(p.ready).toBe(false)});
 it("never waives core passport or a different member or revision",()=>{const p=planRuleDraft(draft,base,[],[{...waiver,code:"COD-PASS"},{...waiver,memberId:"two"},{...waiver,memberRevision:0}]);expect(p.members[0]?.missing).toHaveLength(12)});
 it("never clears a family exception",()=>{const d={...draft,members:[{...draft.members[0]!,facts:{...draft.members[0]!.facts,familySituation:"divorce" as const}}]};const p=planRuleDraft(d,base,[],[waiver]);expect(p.members[0]?.waived).toBeUndefined();expect(p.members[0]?.resolution.blockers).toContain("CONTACT_ESSAFARIA_FAMILY_EXCEPTION")});
 it("rejects waiver for optional or adult slots",()=>{const p=planRuleDraft({...draft,members:[{...draft.members[0]!,facts:{dateOfBirth:"1990-01-01"}}]},base,[]);expect(applicableWaivers("one",1,p.members[0]!.resolution,[waiver])).toEqual([])});
});
