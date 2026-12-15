import {describe,it,expect} from "vitest";
import {simulateRuleCandidate} from "@/lib/smart-rule-editor";
import {CHINA_MINOR_POLICY,CHINA_FIRST_VISA_CODE,NEW_CHINA_MINOR_DOCUMENT_CODES} from "@/lib/china-minor-policy";
import type {RuleRequirement} from "@/lib/application-rules";
const base:RuleRequirement[]=["COD-PASS","DOC-ID-PHOTO","DOC-CRIMINAL-RECORD","DOC-EMPLOYMENT-OR-BUSINESS","DOC-REL"].map(code=>({code,required:true,owner:"traveller",section:"primary"}));
const allowed=[...base.map(r=>r.code),...NEW_CHINA_MINOR_DOCUMENT_CODES,"DOC-FINANCIAL-SPONSORSHIP","DOC-FAMILY-RECORD","DOC-BIRTH-CERTIFICATE","DOC-SCHOOL-CERTIFICATE"];
describe("Rule candidate simulator",()=>{
 it("simulates all 72 combinations plus adult and incomplete profiles",()=>{const r=simulateRuleCandidate(CHINA_MINOR_POLICY,CHINA_FIRST_VISA_CODE,base,allowed);expect(r.scenarios).toHaveLength(75);expect(r.conflicts).toBe(0);expect(r.scenarios.find(s=>s.id==="adult")?.required).toBe(5)});
 it("refuses unknown document codes",()=>expect(()=>simulateRuleCandidate(CHINA_MINOR_POLICY,CHINA_FIRST_VISA_CODE,base,base.map(r=>r.code))).toThrow("UNKNOWN_DOCUMENT_CODE"));
 it("refuses cross-product rules and unknown keys",()=>{expect(()=>simulateRuleCandidate(CHINA_MINOR_POLICY,"OTHER",base,allowed)).toThrow("PRODUCT_MISMATCH");expect(()=>simulateRuleCandidate({...CHINA_MINOR_POLICY,enabled:true},CHINA_FIRST_VISA_CODE,base,allowed)).toThrow()});
 it("detects contradictory owners",()=>{const p={...CHINA_MINOR_POLICY,rules:[...CHINA_MINOR_POLICY.rules,{when:[{field:"minor",equals:true}],actions:[{kind:"owner",code:"DOC-REL",owner:"father"}]}]};expect(simulateRuleCandidate(p,CHINA_FIRST_VISA_CODE,base,allowed).conflicts).toBeGreaterThan(0)});
});
