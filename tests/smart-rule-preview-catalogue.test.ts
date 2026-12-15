import {describe,it,expect} from "vitest";
import {previewChinaQualification,qualificationCatalogue,qualificationProduct} from "@/lib/smart-rule-preview-catalogue";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
import {planRuleDraft} from "@/lib/application-rule-draft";
const env={VERCEL_ENV:"preview",DATABASE_SCHEMA:"visa_os_preview"};
const legacy={code:"CLV",countryIso2:"CN",fee:"11000.00",minDays:3,maxDays:5};
describe("China native preview catalogue routing",()=>{
 it("matches the old isolated preview product without changing production codes",()=>{expect(previewChinaQualification(legacy,env)).toBe(true);expect(previewChinaQualification(legacy,{...env,VERCEL_ENV:"production"})).toBe(false);expect(previewChinaQualification(legacy,{...env,DATABASE_SCHEMA:"visa_os"})).toBe(false)});
 it("never redirects renewal, other countries, or an enabled real submission",()=>{expect(previewChinaQualification({...legacy,code:"CHN-VIS-STK-STD-RNW-S30-V90"},env)).toBe(false);expect(previewChinaQualification({...legacy,countryIso2:"FR"},env)).toBe(false);expect(previewChinaQualification(legacy,{...env,SMART_RULES_SUBMISSION_ENABLED:"true"})).toBe(false)});
 it("rejects unexpected legacy price or processing",()=>{expect(previewChinaQualification({...legacy,fee:"6500"},env)).toBe(false);expect(previewChinaQualification({...legacy,maxDays:8},env)).toBe(false)});
 it("uses real catalogue when canonical programme is available",()=>{const current={...legacy,code:CHINA_FIRST_VISA_CODE};expect(qualificationProduct([legacy,current],env)).toEqual(current);const real=[{code:"COD-PASS",documentTypeId:"real",name:"Passport",required:true,notes:null}];expect(qualificationCatalogue(current,"fr",real,env)).toBe(real)});
 it("supplies non-UUID reference slots with the five validated requirements, and resolves 12 for a schoolchild",()=>{const c=qualificationCatalogue(legacy,"en",[],env)!;expect(c).toHaveLength(5);expect(c.every(d=>d.documentTypeId.startsWith("qualification:"))).toBe(true);const p=planRuleDraft({id:"test",agencyId:"test",createdOn:"2026-12-15",productCode:CHINA_FIRST_VISA_CODE,revision:0,members:[{id:"1",revision:0,facts:{dateOfBirth:"2014-01-01",guardian:"father",schooling:"yes",authorization:"joint",familySituation:"none"}}]},c,[]);expect(p.blockers).toEqual([]);expect(p.members[0]?.missing).toHaveLength(12)});
});
