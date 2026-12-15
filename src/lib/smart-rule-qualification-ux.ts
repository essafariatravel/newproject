import type {PlannedMember} from "./application-rule-draft";
import type {RuleRequirement} from "./application-rules";
export const QUALIFICATION_FILE_MAX=2*1024*1024;
export const QUALIFICATION_SLOT_MAX=3;
type FileMeta={name:string;type:string;size:number};
const mimeByExtension:Record<string,string>={pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
export function allowedQualificationFile(f:FileMeta,section:RuleRequirement["section"]){
 const extension=f.name.split(".").pop()?.toLowerCase()??"";
 const mime=mimeByExtension[extension];
 return Boolean(mime&&f.name.includes(".")&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=QUALIFICATION_FILE_MAX&&(f.type===""||f.type===mime)&&(section==="primary"||["pdf","jpg","jpeg","png"].includes(extension)));
}
export function qualificationSubject(name:string,nationality:string){return JSON.stringify([name.trim().replace(/\s+/g," ").toLowerCase(),nationality.trim().toUpperCase()])}
export function qualificationProgress(member:PlannedMember){
 const total=member.resolution.requirements.filter(r=>r.required).length;
 return {total,completed:Math.max(0,total-member.missing.length)};
}
export function nextQualificationSlot(requirements:readonly RuleRequirement[],missing:readonly string[],current:string){
 const start=requirements.findIndex(r=>r.code===current);
 for(let offset=1;offset<=requirements.length;offset++){const r=requirements[(start+offset)%requirements.length];if(r&&missing.includes(r.code))return r.code;}
 return null;
}
