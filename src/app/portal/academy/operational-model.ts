import type {VisaEvidence} from "./visa-provenance";
export type AcademyProgram={id:string;name:string;minDays?:number;maxDays?:number;version?:number;evidence?:VisaEvidence;requirements:{id:string;name:string;required:boolean}[]};
export type AcademyCountry={id:string;name:string;iso:string|null;programs:AcademyProgram[]};
export type AcademyCatalogue=AcademyCountry[]|null;
export function trainingChecklistReady(program:AcademyProgram|undefined,checked:readonly string[]):boolean{return !!program&&program.requirements.length>0&&program.requirements.filter(r=>r.required).every(r=>checked.includes(r.id))}
export const documentCases=[{id:"blur",valid:false},{id:"mismatch",valid:false},{id:"ready",valid:true},{id:"expired",valid:false}] as const;
export function normalizeFavouriteIds(value:unknown,allowed:readonly string[]):string[]{return Array.isArray(value)?Array.from(new Set(value.filter((v):v is string=>typeof v==="string"&&allowed.includes(v)))):[]}
