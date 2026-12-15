import {describe,it,expect} from "vitest";
import {familySlotReusable} from "@/lib/smart-rule-family-policy";
import type {RuleRequirement} from "@/lib/application-rules";
const r:RuleRequirement={code:"DOC-FAMILY-RECORD",owner:"family",section:"minor",required:true};
describe("Explicit family sharing scope",()=>{
 it("requires affirmative confirmation",()=>{expect(familySlotReusable(r,r,true)).toBe(true);expect(familySlotReusable(r,r,false)).toBe(false)});
 it("refuses personal and authorization documents",()=>{for(const code of ["COD-PASS","DOC-ID-PHOTO","DOC-REL","DOC-MINOR-JOINT-AUTH","DOC-BIRTH-CERTIFICATE"])expect(familySlotReusable({...r,code},{...r,code},true)).toBe(false)});
 it("refuses mismatched owner or slots",()=>{expect(familySlotReusable(r,{...r,owner:"father"},true)).toBe(false);expect(familySlotReusable(r,{...r,code:"DOC-MINOR-FATHER-ID"},true)).toBe(false)});
});
