import {describe,it,expect} from "vitest";
import {planRuleDraft,rulePlanSnapshot,type RuleDraft,type CatalogueRequirement,type DocumentSelection} from "@/lib/application-rule-draft";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
const base:CatalogueRequirement[]=["COD-PASS","DOC-ID-PHOTO","DOC-CRIMINAL-RECORD","DOC-EMPLOYMENT-OR-BUSINESS","DOC-REL"].map(code=>({code,required:true,documentTypeId:code,name:code,notes:null}));
const draft:RuleDraft={id:"test",agencyId:"fixture",createdOn:"2026-12-15",productCode:CHINA_FIRST_VISA_CODE,revision:0,members:[{id:"adult",facts:{dateOfBirth:"1988-01-01"}},{id:"child",facts:{dateOfBirth:"2014-01-01",guardian:"father",schooling:"yes",authorization:"joint",familySituation:"none"}}]};
const selected=(d:RuleDraft):DocumentSelection[]=>planRuleDraft(d,base,[]).members.flatMap(m=>m.resolution.requirements.map(r=>({memberId:m.id,code:r.code,owner:r.owner,identityRevision:d.revision,guardian:d.members.find(x=>x.id===m.id)?.facts.guardian})));
describe("Conditional draft plan",()=>{
 it("calculates each member independently and never changes the standard adult checklist",()=>{const p=planRuleDraft(draft,base,[]);expect(p.members.map(m=>m.missing.length)).toEqual([5,12]);expect(p.ready).toBe(false)});
 it("does not credit another applicant's files",()=>{const p=planRuleDraft(draft,base,selected(draft).filter(s=>s.memberId==="adult"));expect(p.members[0]?.ready).toBe(true);expect(p.members[1]?.missing).toHaveLength(12)});
 it("requires matching owner and guardian",()=>{const s=selected(draft).map(x=>x.memberId==="child"&&x.owner==="guardian"?{...x,guardian:"mother" as const}:x);expect(planRuleDraft(draft,base,s).members[1]?.missing).toHaveLength(4)});
 it("blocks stale selections after fact correction",()=>{const p=planRuleDraft({...draft,revision:1},base,selected(draft));expect(p.members.map(m=>m.missing.length)).toEqual([5,12])});
 it("creates a historical snapshot only for complete plans",()=>{const p=planRuleDraft(draft,base,selected(draft));expect(p.ready).toBe(true);expect(rulePlanSnapshot(draft,p).members.map(m=>m.age)).toEqual([38,12]);expect(()=>rulePlanSnapshot(draft,planRuleDraft(draft,base,[]))).toThrow("RULE_PLAN_NOT_READY")});
 it("blocks missing base catalogue slots and invalid drafts",()=>{expect(planRuleDraft(draft,base.slice(1),[]).blockers).toContain("RULE_BASE_CATALOGUE_CHANGED");expect(planRuleDraft({...draft,members:[draft.members[0]!,draft.members[0]!]},base,[]).blockers).toContain("DRAFT_MEMBER_CONFLICT");expect(planRuleDraft({...draft,createdOn:"2026-02-30"},base,[]).blockers).toContain("DRAFT_CREATION_INVALID")});
 it("family exception never becomes ready despite all documents",()=>{const d={...draft,members:[{...draft.members[1]!,facts:{...draft.members[1]!.facts,familySituation:"divorce" as const}}]};expect(planRuleDraft(d,base,selected(d)).ready).toBe(false)});
});
