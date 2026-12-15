import type { ConditionalRule, RulePolicy, RuleRequirement } from "./application-rules";
export const CHINA_FIRST_VISA_CODE="CHN-VIS-STK-STD-NEW-S30-V90";
const minor={field:"minor",equals:true} as const;
const add=(code:string,owner:RuleRequirement["owner"],legalization?:RuleRequirement["legalization"])=>({kind:"add",requirement:{code,owner,required:true,section:"minor",...(legalization?{legalization}:{})}} as const);
const baseRules:ConditionalRule[]=[
 {when:[minor],actions:[
  {kind:"owner",code:"DOC-CRIMINAL-RECORD",owner:"guardian"},
  {kind:"owner",code:"DOC-EMPLOYMENT-OR-BUSINESS",owner:"guardian"},
  {kind:"owner",code:"DOC-REL",owner:"guardian"},
  add("DOC-FINANCIAL-SPONSORSHIP","guardian","APC"),
  add("DOC-FAMILY-RECORD","family"),
  add("DOC-BIRTH-CERTIFICATE","traveller"),
  add("DOC-MINOR-FATHER-ID","father"),
  add("DOC-MINOR-MOTHER-ID","mother")
 ]},
 {when:[minor,{field:"schooling",equals:"yes"}],actions:[add("DOC-SCHOOL-CERTIFICATE","traveller")]},
 {when:[minor,{field:"schooling",equals:"no"}],actions:[{kind:"add",requirement:{code:"DOC-SCHOOL-CERTIFICATE",owner:"traveller",required:false,section:"minor"}}]},
 {when:[minor,{field:"authorization",equals:"joint"}],actions:[add("DOC-MINOR-JOINT-AUTH","parents","APC")]},
 {when:[minor,{field:"authorization",equals:"separate"}],actions:[add("DOC-MINOR-FATHER-AUTH","father","APC"),add("DOC-MINOR-MOTHER-AUTH","mother","APC")]},
 {when:[minor,{field:"guardian",equals:"tutor"}],actions:[{kind:"block",reason:"CONTACT_ESSAFARIA_FAMILY_EXCEPTION"}]}
];
for(const situation of ["death","divorce","absent","tutorship","other"]){
 baseRules.push({when:[minor,{field:"familySituation",equals:situation}],actions:[{kind:"block",reason:"CONTACT_ESSAFARIA_FAMILY_EXCEPTION"}]});
}
export const CHINA_MINOR_POLICY:RulePolicy={productCode:CHINA_FIRST_VISA_CODE,version:"china-minor-v1",requiresBirthDate:true,requiredMinorFacts:["guardian","schooling","authorization","familySituation"],rules:baseRules};
/** Proposed logical slots, not existing database IDs. Must be provisioned and mapped before enabling. */
export const NEW_CHINA_MINOR_DOCUMENT_CODES=["DOC-MINOR-FATHER-ID","DOC-MINOR-MOTHER-ID","DOC-MINOR-JOINT-AUTH","DOC-MINOR-FATHER-AUTH","DOC-MINOR-MOTHER-AUTH"] as const;
