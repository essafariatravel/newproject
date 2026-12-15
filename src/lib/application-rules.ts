/**
 * Smart Application Rules — deterministic policy foundation.
 * Pure and side-effect free. Not a submission gate until wired to trusted
 * server-side draft creation and per-applicant catalogue snapshots.
 */
export type RuleOwner = "traveller" | "guardian" | "father" | "mother" | "parents" | "family";
export type RuleRequirement = Readonly<{ code: string; required: boolean; owner: RuleOwner; section: "primary" | "minor"; legalization?: "APC"; }>;
export type RuleFacts = Readonly<{
  dateOfBirth?: string | null;
  createdOn?: string | null;
  guardian?: "father" | "mother" | "tutor";
  schooling?: "yes" | "no";
  authorization?: "joint" | "separate";
  familySituation?: "none" | "death" | "divorce" | "absent" | "tutorship" | "other";
}>;
type Predicate = Readonly<{field: "minor" | "guardian" | "schooling" | "authorization" | "familySituation"; equals: string | boolean}>;
type Action =
  | Readonly<{kind:"add"; requirement: RuleRequirement}>
  | Readonly<{kind:"owner"; code:string; owner:RuleOwner}>
  | Readonly<{kind:"optional"; code:string}>
  | Readonly<{kind:"block"; reason:string}>;
export type ConditionalRule = Readonly<{when:readonly Predicate[]; actions:readonly Action[]}>;
export type RulePolicy = Readonly<{productCode:string; version:string; requiresBirthDate:boolean; requiredMinorFacts:readonly ("guardian"|"schooling"|"authorization"|"familySituation")[]; rules:readonly ConditionalRule[]}>;
export type RuleResolution = Readonly<{policyVersion:string|null; age:number|null; minor:boolean|null; requirements:readonly RuleRequirement[]; blockers:readonly string[]}>;
function parseCivilDate(value: string | null | undefined): [number,number,number] | null {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const y=Number(value.slice(0,4)),m=Number(value.slice(5,7)),d=Number(value.slice(8,10));
  if(y<1 || m<1 || m>12 || d<1) return null;
  const leap=y%4===0&&(y%100!==0||y%400===0);
  const limit=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1]!;
  return d<=limit?[y,m,d]:null;
}
/** Calendar age, never milliseconds. Feb 29 anniversary becomes March 1 in non-leap years. */
export function ageAtCreation(birth:string|null|undefined,createdOn:string|null|undefined):number|null {
  const b=parseCivilDate(birth), c=parseCivilDate(createdOn);
  if(!b||!c||!birth||!createdOn||createdOn<birth)return null;
  return c[0]-b[0]-(c[1]<b[1]||(c[1]===b[1]&&c[2]<b[2])?1:0);
}
const values={guardian:["father","mother","tutor"],schooling:["yes","no"],authorization:["joint","separate"],familySituation:["none","death","divorce","absent","tutorship","other"]} as const;
export function resolveApplicationRules(productCode:string,base:readonly RuleRequirement[],facts:RuleFacts,policies:readonly RulePolicy[]):RuleResolution {
  const matching=policies.filter(p=>p.productCode===productCode);
  const policy=matching[0];
  const blockers=new Set<string>();
  const requirements=new Map<string,RuleRequirement>();
  for(const req of base){
    if(requirements.has(req.code))blockers.add("RULE_CONFIGURATION_CONFLICT");
    requirements.set(req.code,{...req});
  }
  if(matching.length>1)blockers.add("RULE_CONFIGURATION_CONFLICT");
  const age=policy?ageAtCreation(facts.dateOfBirth,facts.createdOn):null;
  const minor=age===null?null:age<18;
  if(policy?.requiresBirthDate&&age===null)blockers.add("BIRTH_DATE_OR_CREATION_DATE_INVALID");
  if(policy&&minor){
    for(const field of policy.requiredMinorFacts){
      const value=facts[field];
      if(!value||!(values[field] as readonly string[]).includes(value))blockers.add("MISSING_OR_INVALID_"+field.toUpperCase());
    }
  }
  const resolvedFacts={...facts,minor};
  const modifications=new Map<string,string>();
  for(const rule of policy?.rules??[]){
    if(!rule.when.every(p=>resolvedFacts[p.field]===p.equals))continue;
    for(const action of rule.actions){
      if(action.kind==="block"){blockers.add(action.reason);continue;}
      const code=action.kind==="add"?action.requirement.code:action.code;
      const key=code+":"+(action.kind==="owner"?"owner":action.kind==="optional"?"required":"add");
      const signature=JSON.stringify(action);
      if(modifications.has(key)&&modifications.get(key)!==signature){blockers.add("RULE_CONFIGURATION_CONFLICT");continue;}
      if(modifications.get(key)===signature)continue;
      modifications.set(key,signature);
      if(action.kind==="add"){
        if(requirements.has(code)){blockers.add("RULE_CONFIGURATION_CONFLICT");continue;}
        requirements.set(code,{...action.requirement});
      }else{
        const current=requirements.get(code);
        if(!current){blockers.add("RULE_CONFIGURATION_CONFLICT");continue;}
        requirements.set(code,action.kind==="owner"?{...current,owner:action.owner}:{...current,required:false});
      }
    }
  }
  return {policyVersion:policy?.version??null,age,minor,requirements:[...requirements.values()],blockers:[...blockers]};
}
/** Completeness only, not file authenticity, permission, identity or storage validation. */
export function missingRuleDocuments(resolution:RuleResolution,provided:ReadonlySet<string>):string[]{
  return resolution.requirements.filter(r=>r.required&&!provided.has(r.code)).map(r=>r.code);
}
