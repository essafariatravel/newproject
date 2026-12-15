import {z} from "zod";
import {resolveApplicationRules,type RuleFacts,type RuleRequirement,type RulePolicy} from "./application-rules";
const code=z.string().regex(/^[A-Z0-9_-]{1,120}$/);
const owner=z.enum(["traveller","guardian","father","mother","parents","family"]);
const fact=z.enum(["guardian","schooling","authorization","familySituation"]);
const requirement=z.object({code,required:z.boolean(),owner,section:z.enum(["primary","minor"]),legalization:z.literal("APC").optional()}).strict();
const predicate=z.discriminatedUnion("field",[
 z.object({field:z.literal("minor"),equals:z.boolean()}).strict(),
 z.object({field:z.literal("guardian"),equals:z.enum(["father","mother","tutor"])}).strict(),
 z.object({field:z.literal("schooling"),equals:z.enum(["yes","no"])}).strict(),
 z.object({field:z.literal("authorization"),equals:z.enum(["joint","separate"])}).strict(),
 z.object({field:z.literal("familySituation"),equals:z.enum(["none","death","divorce","absent","tutorship","other"])}).strict()
]);
const action=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("add"),requirement}).strict(),
 z.object({kind:z.literal("owner"),code,owner}).strict(),
 z.object({kind:z.literal("optional"),code}).strict(),
 z.object({kind:z.literal("block"),reason:code}).strict()
]);
export const candidatePolicySchema=z.object({productCode:code,version:z.string().regex(/^[a-zA-Z0-9_.-]{1,100}$/),requiresBirthDate:z.boolean(),requiredMinorFacts:z.array(fact).max(4),rules:z.array(z.object({when:z.array(predicate).min(1).max(5),actions:z.array(action).min(1).max(30)}).strict()).min(1).max(30)}).strict();
export function simulateRuleCandidate(input:unknown,productCode:string,base:readonly RuleRequirement[],allowedCodes:readonly string[]){
 const policy=candidatePolicySchema.parse(input) as RulePolicy;
 if(policy.productCode!==productCode)throw Error("PRODUCT_MISMATCH");
 if(new Set(policy.requiredMinorFacts).size!==policy.requiredMinorFacts.length)throw Error("DUPLICATE_REQUIRED_FACT");
 for(const rule of policy.rules){
  if(new Set(rule.when.map(p=>p.field)).size!==rule.when.length)throw Error("DUPLICATE_PREDICATE");
  for(const a of rule.actions){if(a.kind!=="block"&&!allowedCodes.includes(a.kind==="add"?a.requirement.code:a.code))throw Error("UNKNOWN_DOCUMENT_CODE")}
 }
 const scenarios:{id:string;facts:RuleFacts}[]=[{id:"adult",facts:{createdOn:"2026-12-15",dateOfBirth:"1990-01-01"}},{id:"unknown-birth-date",facts:{createdOn:"2026-12-15"}},{id:"minor-missing-facts",facts:{createdOn:"2026-12-15",dateOfBirth:"2014-01-01"}}];
 for(const guardian of ["father","mother","tutor"] as const)for(const schooling of ["yes","no"] as const)for(const authorization of ["joint","separate"] as const)for(const familySituation of ["none","death","divorce","absent","tutorship","other"] as const)scenarios.push({id:[guardian,schooling,authorization,familySituation].join("/"),facts:{createdOn:"2026-12-15",dateOfBirth:"2014-01-01",guardian,schooling,authorization,familySituation}});
 const results=scenarios.map(s=>{const r=resolveApplicationRules(productCode,base,s.facts,[policy]);return {id:s.id,required:r.requirements.filter(x=>x.required).length,blockers:r.blockers}});
 return {version:policy.version,scenarios:results,conflicts:results.filter(r=>r.blockers.includes("RULE_CONFIGURATION_CONFLICT")).length};
}
