import type {RuleRequirement,RuleResolution} from "./application-rules";
export type RuleWaiver=Readonly<{id:string;memberId:string;code:string;memberRevision:number}>;
/** Conservative first release: only complementary minor documents, never the
 * core identity and never the family-exception block. */
export function waiverAllowed(resolution:RuleResolution,requirement:RuleRequirement){
 return resolution.minor===true&&resolution.blockers.length===0&&requirement.required&&requirement.section==="minor";
}
export function applicableWaivers(memberId:string,revision:number,resolution:RuleResolution,waivers:readonly RuleWaiver[]){
 return waivers.filter(w=>w.memberId===memberId&&w.memberRevision===revision&&resolution.requirements.some(r=>r.code===w.code&&waiverAllowed(resolution,r)));
}
