import {moduleIds,type Locale,type ModuleId} from "./curriculum";
import type {Curriculum} from "./lms-model";
import type {AcademyCatalogue} from "./operational-model";
export type KnowledgeResult={kind:"lesson";id:ModuleId;title:string;summary:string}|{kind:"destination";id:string;title:string;programs:{name:string;requirements:{name:string;required:boolean}[]}[]};
export function knowledgeSearch(locale:Locale,curriculum:Curriculum[Locale],catalogue:AcademyCatalogue,query:string):KnowledgeResult[]{
 const normalize=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase(locale);
 const terms=normalize(query.slice(0,160)).trim().split(/\s+/).filter(Boolean);if(!terms.length)return [];
 const score=(s:string)=>{const v=normalize(s);return terms.filter(t=>v.includes(t)).length};
 const entries:{score:number;result:KnowledgeResult}[]=[];
 for(const id of moduleIds){const l=curriculum[id],n=score([l.title,l.summary,...l.steps,l.question].join(" "));if(n===terms.length)entries.push({score:n+score(l.title)*2,result:{kind:"lesson",id,title:l.title,summary:l.summary}})}
 for(const d of catalogue??[]){const programs=d.programs.filter(p=>score([d.name,p.name,...p.requirements.map(r=>r.name)].join(" "))===terms.length);if(programs.length)entries.push({score:terms.length+score(d.name)*2,result:{kind:"destination",id:d.id,title:d.name,programs}})}
 return entries.sort((a,b)=>b.score-a.score).slice(0,12).map(x=>x.result)
}
