import {lessons,moduleIds,isModuleId,type Locale,type ModuleId} from "./curriculum";
export type Lesson=typeof lessons.fr[ModuleId];
export type LessonBundle=Record<Locale,Lesson>;
export type Curriculum=typeof lessons;
export type Versions=Record<ModuleId,number>;
export type LearningState={completed:ModuleId[];favourites:ModuleId[];review:ModuleId[];versions:Versions};
export const locales=["fr","en","ar"] as const;
export function isLocale(x:unknown):x is Locale{return typeof x==="string"&&(locales as readonly string[]).includes(x)}
function plain(x:unknown,max:number):x is string{return typeof x==="string"&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x)}
export function cleanLesson(x:unknown):Lesson|null{
 if(!x||typeof x!=="object"||Array.isArray(x))return null;
 const r=x as Record<string,unknown>;
 if(!plain(r.title,150)||!plain(r.summary,500)||!plain(r.question,500)||!plain(r.explanation,1000)||!plain(r.action,120)||!Array.isArray(r.steps)||r.steps.length!==3||!Array.from(r.steps).every(v=>plain(v,1000))||!Array.isArray(r.choices)||r.choices.length!==3||!Array.from(r.choices).every(v=>plain(v,500))||new Set(r.choices.map(v=>v.trim())).size!==3||typeof r.correct!=="number"||!Number.isInteger(r.correct)||r.correct<0||r.correct>2)return null;
 return {title:r.title.trim(),summary:r.summary.trim(),question:r.question.trim(),explanation:r.explanation.trim(),action:r.action.trim(),steps:r.steps.map(v=>v.trim()),choices:r.choices.map(v=>v.trim()),correct:r.correct};
}
export function cleanBundle(x:unknown):LessonBundle|null{
 if(!x||typeof x!=="object"||Array.isArray(x))return null;
 const r=x as Record<string,unknown>,fr=cleanLesson(r.fr),en=cleanLesson(r.en),ar=cleanLesson(r.ar);
 return fr&&en&&ar?{fr,en,ar}:null;
}
export function builtinBundle(id:ModuleId):LessonBundle{return {fr:lessons.fr[id],en:lessons.en[id],ar:lessons.ar[id]}}
export function defaultVersions():Versions{return Object.fromEntries(moduleIds.map(id=>[id,0])) as Versions}
export function validVersion(x:unknown):x is number{return typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<=2147483646}
export function academyEnabled(env:Record<string,string|undefined>):boolean{return env.ESSAFARIA_ACADEMY_LMS==="true"&&((env.VERCEL_ENV==="production"&&env.DATABASE_SCHEMA==="visa_os"&&(!env.VERCEL_TARGET_ENV||env.VERCEL_TARGET_ENV==="production"))||(env.VERCEL_ENV==="preview"&&env.DATABASE_SCHEMA==="visa_os_preview")||(!env.VERCEL_ENV&&env.NODE_ENV==="development"&&env.ESSAFARIA_ACADEMY_LOCAL_DB==="true"&&env.DATABASE_SCHEMA==="public"&&/^postgres(?:ql)?:\/\/[^@/]+@(?:localhost|127\.0\.0\.1):5434\/essafaria_test$/.test(env.DATABASE_URL??"")))}
export function scoreLesson(id:unknown,locale:unknown,answer:unknown,bundle:LessonBundle):boolean{return isModuleId(id)&&isLocale(locale)&&typeof answer==="number"&&Number.isInteger(answer)&&answer>=0&&answer<=2&&bundle[locale].correct===answer}
export function resolveState(rows:readonly {module_id:string;version:number;completed:boolean;needs_review:boolean;favourite:boolean}[],versions:Versions):LearningState{
 const result:LearningState={completed:[],favourites:[],review:[],versions};
 for(const row of rows){if(!isModuleId(row.module_id))continue;const id=row.module_id;if(row.favourite&&!result.favourites.includes(id))result.favourites.push(id);if(row.version!==versions[id])continue;if(row.completed&&!result.completed.includes(id))result.completed.push(id);if(row.needs_review&&!result.review.includes(id))result.review.push(id)}
 return result;
}
