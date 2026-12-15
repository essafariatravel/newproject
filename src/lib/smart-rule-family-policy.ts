import type {RuleRequirement} from "./application-rules";
export function familySlotReusable(source:RuleRequirement,target:RuleRequirement,confirmed:boolean){
 return confirmed&&source.code===target.code&&source.owner===target.owner&&["DOC-FAMILY-RECORD","DOC-MINOR-FATHER-ID","DOC-MINOR-MOTHER-ID"].includes(source.code)&&source.section==="minor"&&target.section==="minor";
}
