import {cleanBundle,isLocale,type LessonBundle} from "./lms-model";
import {cleanResource,type ResourceBundle} from "./resource-model";
import type {Locale} from "./curriculum";
export type Question={prompt:string;choices:readonly [string,string,string];correct:number};
export type QuestionSet=Record<Locale,readonly Question[]>;
export type ContentKind="lesson"|"bank"|"resource";
export type ContentRevision={id:string;kind:ContentKind;key:string;version:number;state:"DRAFT"|"PUBLISHED"|"DISCARDED";availableAt:string|null;content:LessonBundle|QuestionSet|ResourceBundle};
export type Supplement={key:string;version:number;lesson:LessonBundle[Locale];completed:boolean};
export function validContentKey(kind:unknown,key:unknown):key is string{return typeof key==="string"&&(kind==="bank"?key==="assessment":(kind==="lesson"&&/^extra-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)||kind==="resource"&&/^resource-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key))&&key.length<=64)}
function text(x:unknown,max:number):x is string{return typeof x==="string"&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x)}
export function cleanQuestionSet(x:unknown):QuestionSet|null{
 if(!x||typeof x!=="object"||Array.isArray(x))return null;const raw=x as Record<string,unknown>,out={} as QuestionSet;
 for(const locale of ["fr","en","ar"] as const){const a=raw[locale];if(!Array.isArray(a)||a.length<8||a.length>32)return null;const rows:Question[]=[];const prompts=new Set<string>();for(const row of Array.from(a)){if(!row||typeof row!=="object"||!text(row.prompt,500)||!Array.isArray(row.choices)||row.choices.length!==3||!Array.from(row.choices).every(v=>text(v,500))||!Number.isInteger(row.correct)||row.correct<0||row.correct>2)return null;const prompt=row.prompt.trim(),choices=row.choices.map((v:string)=>v.trim()) as [string,string,string];const key=prompt.normalize("NFKC").toLocaleLowerCase(locale);if(prompts.has(key)||new Set(choices).size!==3)return null;prompts.add(key);rows.push({prompt,choices,correct:row.correct})}out[locale]=rows}
 return out.fr.length===out.en.length&&out.fr.length===out.ar.length?out:null;
}
export function cleanContent(kind:ContentKind,x:unknown){return kind==="bank"?cleanQuestionSet(x):kind==="resource"?cleanResource(x):cleanBundle(x)}
/** Dates are explicitly in Algeria (UTC+01), never in the browser's arbitrary timezone. */
export function parsePublicationDate(x:unknown,now:Date):string|null|undefined{
 if(x===null||x==="")return null;if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x))return undefined;
 const ms=Date.parse(x+"+01:00");if(!Number.isFinite(ms)||new Date(ms+3600000).toISOString().slice(0,16)!==x||ms<=now.getTime()||ms>now.getTime()+366*86400000)return undefined;return new Date(ms).toISOString();
}
export function contentLocale(x:unknown):Locale|null{return isLocale(x)?x:null}
