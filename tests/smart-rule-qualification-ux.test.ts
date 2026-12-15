import {describe,it,expect} from "vitest";
import {allowedQualificationFile,qualificationSubject,qualificationProgress,nextQualificationSlot} from "@/lib/smart-rule-qualification-ux";
import type {RuleRequirement} from "@/lib/application-rules";
const req=(code:string):RuleRequirement=>({code,required:true,section:"primary",owner:"traveller"});
describe("Minor UX qualification helpers",()=>{
 it("preserves the native main-document formats and restricts complementary pieces",()=>{expect(allowedQualificationFile({name:"x.docx",type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",size:100},"primary")).toBe(true);expect(allowedQualificationFile({name:"x.docx",type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",size:100},"minor")).toBe(false)});
 it("rejects empty, oversized and mismatched file metadata",()=>{expect(allowedQualificationFile({name:"x.pdf",type:"image/jpeg",size:100},"minor")).toBe(false);expect(allowedQualificationFile({name:"x.pdf",type:"application/pdf",size:0},"minor")).toBe(false);expect(allowedQualificationFile({name:"x.pdf",type:"application/pdf",size:2097153},"minor")).toBe(false)});
 it("normalizes presentation edits but distinguishes changed declared identity",()=>{expect(qualificationSubject("  Test Person ","dz")).toBe(qualificationSubject("test person","DZ"));expect(qualificationSubject("Test Person","DZ")).not.toBe(qualificationSubject("Other Person","DZ"));expect(qualificationSubject("Test Person","DZ")).not.toBe(qualificationSubject("Test Person","FR"))});
 it("moves to the next missing slot and wraps, not to completed pieces",()=>{const list=["a","b","c"].map(req);expect(nextQualificationSlot(list,["a","c"],"a")).toBe("c");expect(nextQualificationSlot(list,["a"],"c")).toBe("a");expect(nextQualificationSlot(list,[],"b")).toBeNull()});
 it("counts required documents instead of physical file count",()=>{expect(qualificationProgress({id:"a",resolution:{policyVersion:null,age:12,minor:true,requirements:[req("a"),req("b"),{...req("c"),required:false}],blockers:[]},missing:["b"],ready:false})).toEqual({total:2,completed:1})});
});
