import {z} from "zod";
import {CHINA_MINOR_POLICY} from "./china-minor-policy";
import {GROUP_MAX} from "./group-policy";
import {ageAtCreation,type RuleFacts,type RuleRequirement} from "./application-rules";
export const SMART_DRAFT_LIMITS={members:GROUP_MAX,activePerOwner:5,files:65,bytes:24*1024*1024,perSlot:3,ttlDays:7} as const;
export const draftFactsSchema=z.object({
 fullName:z.string().trim().max(200).optional(),
 nationality:z.string().trim().max(3).optional(),
 passportNumber:z.string().trim().max(20).optional(),
 passportExpiry:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
 dateOfBirth:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
 guardian:z.enum(["father","mother","tutor"]).optional(),
 schooling:z.enum(["yes","no"]).optional(),
 authorization:z.enum(["joint","separate"]).optional(),
 familySituation:z.enum(["none","death","divorce","absent","tutorship","other"]).optional()
}).strict();
export type DraftFacts=z.infer<typeof draftFactsSchema>;
export function smartDraftsEnabled(env:Record<string,string|undefined>=process.env){
 return env.SMART_RULES_DRAFTS_ENABLED==="true"&&((env.VERCEL_ENV==="preview"&&env.DATABASE_SCHEMA==="visa_os_preview")||(env.VERCEL_ENV==="production"&&env.DATABASE_SCHEMA==="visa_os"&&env.SMART_RULES_PRODUCTION_ENABLED==="true"&&(!env.VERCEL_TARGET_ENV||env.VERCEL_TARGET_ENV==="production")));
}
export function validateDraftFacts(input:unknown,createdOn:string):DraftFacts{
 const facts=draftFactsSchema.parse(input);
 if(facts.dateOfBirth&&ageAtCreation(facts.dateOfBirth,createdOn)===null)throw Error("INVALID_BIRTH_DATE");
 if(facts.dateOfBirth&&ageAtCreation(facts.dateOfBirth,createdOn)!>=18){const {guardian:_,schooling:__,authorization:___,familySituation:____,...adult}=facts;return adult;}
 return facts;
}
export function draftBudget(count:number,bytes:number){
 return Number.isSafeInteger(count)&&count>=0&&count<=SMART_DRAFT_LIMITS.files&&Number.isSafeInteger(bytes)&&bytes>=0&&bytes<=SMART_DRAFT_LIMITS.bytes;
}
export function draftMimeAllowed(requirement:RuleRequirement,mime:string){
 return requirement.section==="minor"?["application/pdf","image/jpeg","image/png"].includes(mime):["application/pdf","image/jpeg","image/png","image/webp","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(mime);
}
export function sameDraftFacts(a:DraftFacts,b:DraftFacts){
 const keys=["fullName","nationality","passportNumber","passportExpiry","dateOfBirth","guardian","schooling","authorization","familySituation"] as const;
 return keys.every(k=>(a[k]??null)===(b[k]??null));
}
export function mayReconfirmSelection(prior:{owner:RuleRequirement["owner"];guardian?:RuleFacts["guardian"]|null},current:RuleRequirement,facts:DraftFacts){
 return prior.owner===current.owner&&(current.owner!=="guardian"||Boolean(facts.guardian&&prior.guardian===facts.guardian));
}
export function pinnedPolicyAvailable(version:string){return version===CHINA_MINOR_POLICY.version}

/** A separate opt-in gate; never activate in production or substitute the configured storage provider. */
export function smartSubmissionEnabled(env:Record<string,string|undefined>=process.env){
 return smartDraftsEnabled(env)&&env.SMART_RULES_SUBMISSION_ENABLED==="true"&&(env.STORAGE_PROVIDER===undefined||env.STORAGE_PROVIDER.trim()==="db");
}

export function smartAgencyAllowed(actor:{email:string;agencyId:string|null},env:Record<string,string|undefined>=process.env){return smartDraftsEnabled(env)&&Boolean(actor.agencyId)&&(env.VERCEL_ENV==="production"||actor.email.trim().toLowerCase()==="test@test.com")}
