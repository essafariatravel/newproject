import {moduleIds,type ModuleId} from "./curriculum";
import type {Versions} from "./lms-model";
export const reviewIntervals=[1,3,7,14,30,60] as const;
export type ReviewRow={module_id:string;version:number;completed:boolean;needs_review:boolean;review_stage:number;review_due_at:Date|null};
export type ReviewItem={id:ModuleId;stage:number;dueAt:string|null;status:"new"|"due"|"scheduled"|"retry"};
export type TrainingAssignment={id:ModuleId;dueOn:string|null;completed:boolean};
export type LearnerProfile={reviews:ReviewItem[];assignments:TrainingAssignment[]};
export type TeamMember={id:string;name:string;completed:ModuleId[];assignments:TrainingAssignment[]};
export function nextReview(previous:number,correct:boolean,eligible:boolean):{stage:number;days:number}{const stage=correct&&eligible?Math.min(reviewIntervals.length-1,Math.max(0,Number.isInteger(previous)?previous:0)+1):0;return {stage,days:correct?reviewIntervals[stage]!:0}}
export function deriveReviews(rows:readonly ReviewRow[],versions:Versions,now:Date):ReviewItem[]{return moduleIds.map(id=>{const r=rows.find(v=>v.module_id===id&&v.version===versions[id]);const due=r?.review_due_at;return {id,stage:r?.review_stage??0,dueAt:due?.toISOString()??null,status:r?.needs_review?"retry":!r?.completed?"new":!due||due<=now?"due":"scheduled"}})}
export function validDueDate(value:unknown,today:string):value is string|null{if(value===null)return true;return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value&&value>=today&&Date.parse(value)-Date.parse(today)<=366*86400000}
export function priorityModule(profile:LearnerProfile|null):ModuleId|null{return profile?.assignments.find(v=>!v.completed)?.id??profile?.reviews.find(v=>v.status==="retry"||v.status==="due")?.id??null}

export function cleanAssessmentDraft(value:unknown):(number|null)[]|null{if(!Array.isArray(value)||value.length!==8)return null;const a=Array.from(value);return a.every(v=>v===null||typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=2)?a as (number|null)[]:null}
export function ruleReviewCandidates(flagged:number):ModuleId[]{return Number.isInteger(flagged)&&flagged>0?["first","documents","corrections"]:[]}

export type DependencyStatus="current"|"rule"|"lesson"|"both"|"missing";
export type DependencyRow={module:ModuleId;visaId:string;moduleVersion:number;ruleVersion:number;currentRule:number|null;reviewedAt:string;status:DependencyStatus};
export function dependencyState(moduleVersion:number,currentModule:number,ruleVersion:number,currentRule:number|null,bookable:boolean):DependencyStatus{if(!bookable||currentRule===null)return "missing";const m=moduleVersion!==currentModule,r=ruleVersion!==currentRule;return m&&r?"both":m?"lesson":r?"rule":"current"}
