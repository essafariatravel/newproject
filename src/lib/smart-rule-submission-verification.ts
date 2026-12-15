import {canReconfirmDraftSubject} from "@/lib/smart-rule-file-subject";
import type {DraftFacts} from "@/lib/smart-rule-draft-policy";
import {applicableWaivers,type RuleWaiver} from "@/lib/smart-rule-waiver-policy";
import {assertStoredFileIntegrity} from "@/lib/file-integrity";
import {validateDocumentFormat} from "@/lib/upload-validation";
import {fileNameProblem} from "@/lib/filename";
import {draftBudget,draftMimeAllowed,mayReconfirmSelection} from "@/lib/smart-rule-draft-policy";
import {rulePlanSnapshot,type RuleDraft,type RuleDraftPlan,type DocumentSelection} from "@/lib/application-rule-draft";
export type RegistryEntry={id:string;code:string;name:string;nameFr:string|null;nameAr:string|null;active:boolean;agencyUploadable:boolean};
export type StoredDraftFile={subject_fingerprint?:string;member_id:string;code:string;slot:number;member_revision:number;owner:DocumentSelection["owner"];guardian:DocumentSelection["guardian"]|null;filename:string;mime:string;bytes:number;sha256:string;data:Buffer};
/** Internal submission preparation only. Call with server-read data in a locked transaction.
 * Not an authorization, waiver, authenticity, or wallet operation. Never return bytes to the browser.
 */
export function verifyDraftSubmission(draft:RuleDraft,plan:RuleDraftPlan,registry:readonly RegistryEntry[],files:readonly StoredDraftFile[],waivers:readonly RuleWaiver[]=[]){
 if(!plan.ready)throw Error("RULE_PLAN_NOT_READY");
 if(!draftBudget(files.length,files.reduce((n,f)=>n+f.bytes,0)))throw Error("RULE_DRAFT_LIMIT");
 const snapshot=rulePlanSnapshot(draft,plan),mapped=new Map<string,RegistryEntry>(),ids=new Set<string>();
 const codes=new Set(plan.members.flatMap(m=>m.resolution.requirements.map(r=>r.code)));
 for(const code of codes){
  const matches=registry.filter(d=>d.code===code&&d.active&&d.agencyUploadable);
  if(matches.length!==1||ids.has(matches[0]!.id))throw Error("RULE_DOCUMENT_REGISTRY_INVALID");
  mapped.set(code,matches[0]!);ids.add(matches[0]!.id);
 }
 const members=plan.members.map(m=>{
  const member=draft.members.find(x=>x.id===m.id)!;
  const authorized=applicableWaivers(m.id,member.revision,m.resolution,waivers);
  if(m.resolution.blockers.length||new Set(m.waived??[]).size!==new Set(authorized.map(w=>w.code)).size||authorized.some(w=>!m.waived?.includes(w.code)))throw Error("RULE_WAIVER_INVALID");
  const requirements=m.resolution.requirements.map(r=>({...r,waiverId:authorized.find(w=>w.code===r.code)?.id??null,documentTypeId:mapped.get(r.code)!.id,name:mapped.get(r.code)!.name,nameFr:mapped.get(r.code)!.nameFr,nameAr:mapped.get(r.code)!.nameAr}));
  const usable=files.filter(f=>f.member_id===m.id&&f.member_revision===member.revision&&(!((member.facts as DraftFacts).fullName)||Boolean(f.subject_fingerprint&&canReconfirmDraftSubject(f.subject_fingerprint,member.facts as DraftFacts)))&&requirements.some(r=>r.code===f.code&&mayReconfirmSelection(f,r,member.facts)));
  const slots=new Set<string>();
  for(const f of usable){
   const req=requirements.find(r=>r.code===f.code)!;
   if(!Number.isInteger(f.slot)||f.slot<0||f.slot>2||slots.has(f.code+":"+f.slot)||fileNameProblem(f.filename)||!draftMimeAllowed(req,f.mime))throw Error("RULE_FILE_INVALID");
   slots.add(f.code+":"+f.slot);
   assertStoredFileIntegrity({data:f.data,expectedSizeBytes:f.bytes,expectedSha256:f.sha256});
   validateDocumentFormat({name:f.filename,type:f.mime,data:f.data});
  }
  if(requirements.some(r=>r.required&&!r.waiverId&&!usable.some(f=>f.code===r.code)))throw Error("REQUIRED_DOCUMENT_MISSING");
  return {id:m.id,requirements,documents:usable.map(f=>({documentTypeId:mapped.get(f.code)!.id,code:f.code,sha256:f.sha256,file:{name:f.filename,type:f.mime,size:f.bytes,data:f.data}}))};
 });
 return {snapshot,members};
}
