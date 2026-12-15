import {describe,it,expect} from "vitest";
import {verifyDraftSubmission,type RegistryEntry,type StoredDraftFile} from "@/lib/smart-rule-submission-verification";
import {planRuleDraft,type RuleDraft,type CatalogueRequirement,type DocumentSelection} from "@/lib/application-rule-draft";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
import {sha256Hex} from "@/lib/file-integrity";
const draft:RuleDraft={id:"fixture",agencyId:"fixture",createdOn:"2026-12-15",productCode:CHINA_FIRST_VISA_CODE,revision:0,members:[{id:"minor",revision:0,facts:{dateOfBirth:"2014-01-01",guardian:"father",schooling:"yes",authorization:"joint",familySituation:"none"}}]};
const base:CatalogueRequirement[]=["COD-PASS","DOC-ID-PHOTO","DOC-CRIMINAL-RECORD","DOC-EMPLOYMENT-OR-BUSINESS","DOC-REL"].map(code=>({code,required:true,documentTypeId:code,name:code,notes:null}));
function fixture(){
 const r=planRuleDraft(draft,base,[]).members[0]!.resolution.requirements;
 const registry:RegistryEntry[]=r.map(x=>({id:x.code,code:x.code,name:x.code,nameFr:null,nameAr:null,active:true,agencyUploadable:true}));
 const files:StoredDraftFile[]=r.filter(x=>x.required).map(x=>{const data=Buffer.from("%PDF-"+x.code);return {member_id:"minor",code:x.code,slot:0,member_revision:0,owner:x.owner,guardian:x.owner==="guardian"?"father":null,filename:x.code+".pdf",mime:"application/pdf",bytes:data.length,sha256:sha256Hex(data),data}});
 const selections:DocumentSelection[]=files.map(f=>({memberId:f.member_id,code:f.code,owner:f.owner,guardian:f.guardian??undefined,identityRevision:f.member_revision}));
 const plan=planRuleDraft(draft,base,selections);
 return {registry,files,plan}
}
describe("Conditional submission preparation",()=>{
 it("maps every required slot to active agency-uploadable registry entries and verified files",()=>{const x=fixture(),v=verifyDraftSubmission(draft,x.plan,x.registry,x.files);expect(v.members[0]?.documents).toHaveLength(12);expect(v.snapshot.members[0]?.minor).toBe(true)});
 it("rejects missing or non-uploadable registry entries",()=>{const x=fixture();expect(()=>verifyDraftSubmission(draft,x.plan,x.registry.slice(1),x.files)).toThrow("RULE_DOCUMENT_REGISTRY_INVALID");expect(()=>verifyDraftSubmission(draft,x.plan,x.registry.map((d,i)=>i===0?{...d,agencyUploadable:false}:d),x.files)).toThrow("RULE_DOCUMENT_REGISTRY_INVALID")});
 it("rejects tampered file content and size",()=>{const x=fixture(),bad=x.files.map((f,i)=>i===0?{...f,data:Buffer.from("fake")}:f);expect(()=>verifyDraftSubmission(draft,x.plan,x.registry,bad)).toThrow("Stored file integrity check failed")});
 it("does not accept a fake ready plan with missing files or wrong guardian",()=>{const x=fixture();expect(()=>verifyDraftSubmission(draft,x.plan,x.registry,x.files.slice(1))).toThrow("REQUIRED_DOCUMENT_MISSING");expect(()=>verifyDraftSubmission(draft,x.plan,x.registry,x.files.map(f=>f.owner==="guardian"?{...f,guardian:"mother" as const}:f))).toThrow("REQUIRED_DOCUMENT_MISSING")});
 it("rejects duplicate slot even if metadata looks valid",()=>{const x=fixture();expect(()=>verifyDraftSubmission(draft,x.plan,x.registry,[...x.files,x.files[0]!])).toThrow("RULE_FILE_INVALID")});
 it("rejects incompatible declared MIME even with correct hash",()=>{const x=fixture();expect(()=>verifyDraftSubmission(draft,x.plan,x.registry,x.files.map((f,i)=>i===0?{...f,mime:"image/jpeg"}:f))).toThrow()});
});
