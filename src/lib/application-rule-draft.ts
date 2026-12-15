import {applicableWaivers,type RuleWaiver} from "./smart-rule-waiver-policy";
import { ageAtCreation, resolveApplicationRules, type RuleFacts, type RuleRequirement, type RuleResolution } from "./application-rules";
import { CHINA_FIRST_VISA_CODE, CHINA_MINOR_POLICY } from "./china-minor-policy";

export type CatalogueRequirement = Readonly<{code:string;required:boolean;documentTypeId:string;name:string;notes:string|null}>;
export type DraftMember = Readonly<{id:string;revision:number;facts:Omit<RuleFacts,"createdOn">}>;
export type RuleDraft = Readonly<{id:string;agencyId:string;createdOn:string;productCode:string;revision:number;members:readonly DraftMember[]}>;
export type DocumentSelection = Readonly<{memberId:string;code:string;owner:RuleRequirement["owner"];guardian?:RuleFacts["guardian"];identityRevision:number}>;
export type PlannedMember = Readonly<{id:string;resolution:RuleResolution;missing:readonly string[];waived?:readonly string[];ready:boolean}>;
export type RuleDraftPlan = Readonly<{members:readonly PlannedMember[];blockers:readonly string[];ready:boolean}>;
/** Draft identity and creation date must originate from a trusted server record on submission.
 * Preview supplies ephemeral synthetic state only; this module performs no authorization.
 */
export function planRuleDraft(draft:RuleDraft, catalogue:readonly CatalogueRequirement[], selections:readonly DocumentSelection[],waivers:readonly RuleWaiver[]=[]):RuleDraftPlan {
 const blockers=new Set<string>();
 if(!draft.id||!draft.agencyId||!Number.isSafeInteger(draft.revision)||draft.revision<0||!draft.members.length||draft.members.length>20)blockers.add("DRAFT_INVALID");
 if(new Set(draft.members.map(m=>m.id)).size!==draft.members.length||draft.members.some(m=>!m.id||!Number.isSafeInteger(m.revision)||m.revision<0))blockers.add("DRAFT_MEMBER_CONFLICT");
 if(ageAtCreation(draft.createdOn,draft.createdOn)!==0)blockers.add("DRAFT_CREATION_INVALID");
 if(draft.productCode!==CHINA_FIRST_VISA_CODE)blockers.add("DRAFT_POLICY_NOT_AVAILABLE");
 const requiredBase=["COD-PASS","DOC-ID-PHOTO","DOC-CRIMINAL-RECORD","DOC-EMPLOYMENT-OR-BUSINESS","DOC-REL"];
 if(requiredBase.some(code=>!catalogue.some(r=>r.code===code&&r.required)))blockers.add("RULE_BASE_CATALOGUE_CHANGED");
 const base:RuleRequirement[]=catalogue.map(r=>({code:r.code,required:r.required,owner:"traveller",section:"primary"}));
 const members=draft.members.map(m=>{
  const facts={...m.facts,createdOn:draft.createdOn};
  const resolution=resolveApplicationRules(draft.productCode,base,facts,[CHINA_MINOR_POLICY]);
  const waived=applicableWaivers(m.id,m.revision,resolution,waivers).map(w=>w.code);
  const missing=resolution.requirements.filter(r=>r.required&&!waived.includes(r.code)&&!selections.some(s=>s.memberId===m.id&&s.code===r.code&&s.owner===r.owner&&s.identityRevision===m.revision&&(r.owner!=="guardian"||s.guardian===facts.guardian))).map(r=>r.code);
  return {id:m.id,resolution,missing,...(waived.length?{waived}:{}),ready:resolution.blockers.length===0&&missing.length===0};
 });
 return {members,blockers:[...blockers],ready:!blockers.size&&members.every(m=>m.ready)};
}
/** A deterministic submission snapshot. Must only be persisted after authorization,
 * real file verification and a successful atomic commit. Never accepts client proof. */
export function rulePlanSnapshot(draft:RuleDraft,plan:RuleDraftPlan){
 if(!plan.ready||plan.members.length!==draft.members.length||plan.members.some((m,i)=>m.id!==draft.members[i]?.id||!m.ready))throw Error("RULE_PLAN_NOT_READY");
 return {version:1,productCode:draft.productCode,createdOn:draft.createdOn,revision:draft.revision,members:plan.members.map(m=>({id:m.id,memberRevision:draft.members.find(x=>x.id===m.id)!.revision,policyVersion:m.resolution.policyVersion,age:m.resolution.age,minor:m.resolution.minor,requirements:m.resolution.requirements.map(r=>({...r})),...(m.waived?.length?{waived:[...m.waived]}:{})}))};
}
