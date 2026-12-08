import {isModuleId,moduleIds,type ModuleId,type Locale} from "./curriculum";
import {parseAcademyView,type AcademyView} from "./experience-model";
export type NavigationMemory={view:AcademyView;module:ModuleId|null;filter:"all"|"done"|"todo"|"favourites"};
export function normalizeNavigation(x:unknown):NavigationMemory{
 const r=x&&typeof x==="object"?x as Record<string,unknown>:{};
 const view=parseAcademyView(r.view);return {view,module:view==="training"&&isModuleId(r.module)?r.module:null,filter:r.filter==="done"||r.filter==="todo"||r.filter==="favourites"?r.filter:"all"};
}
export const paths={foundation:["first","documents","tracking"],operations:["travellers","groups","corrections"],business:["wallet","marketing"]} as const;
export type PathId=keyof typeof paths;
export function pathProgress(completed:readonly ModuleId[]){return (Object.keys(paths) as PathId[]).map(id=>({id,done:paths[id].filter(m=>completed.includes(m)).length,total:paths[id].length,modules:paths[id]}))}
export type ReviewMemory=Partial<Record<ModuleId,{at:number;version:number}>>;
const DAY=86400000;
export function normalizeReviews(x:unknown,now:number):ReviewMemory{const out:ReviewMemory={};if(!x||typeof x!=="object")return out;for(const id of moduleIds){const row=(x as Record<string,unknown>)[id];if(!row||typeof row!=="object")continue;const {at,version}=row as {at?:unknown;version?:unknown};if(typeof at==="number"&&Number.isFinite(at)&&at>0&&at<=now&&typeof version==="number"&&Number.isInteger(version)&&version>=0)out[id]={at,version}}return out}
export function reviewDue(id:ModuleId,version:number,records:ReviewMemory,now:number){const r=records[id];return !!r&&r.version===version&&now-r.at>=7*DAY}
export function dailyModule(day:string):ModuleId{let hash=0;for(const c of day)hash=(hash*31+c.charCodeAt(0))>>>0;return moduleIds[hash%moduleIds.length]!}
export function algeriaDay(now:Date){return new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Algiers",year:"numeric",month:"2-digit",day:"2-digit"}).format(now)}
export const pathLabels={fr:{foundation:"Fondamentaux",operations:"Opérations",business:"Gestion et développement"},en:{foundation:"Foundations",operations:"Operations",business:"Management and growth"},ar:{foundation:"الأساسيات",operations:"العمليات",business:"الإدارة والتطوير"}} satisfies Record<Locale,Record<PathId,string>>;
