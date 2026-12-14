import {moduleIds,type ModuleId} from "./curriculum";
export type AcademyView="training"|"dest"|"lab"|"sim"|"workshops"|"resources"|"knowledge"|"assessment"|"commercial"|"compare"|"supplements"|"library";
export type AcademySection="training"|"dest"|"practice"|"resources"|"assessment";
export type LearningSignal={replacements:number;openCorrections:number;submitted?:number};
export const sectionFor=(v:AcademyView):AcademySection=>v==="lab"||v==="sim"||v==="workshops"?"practice":v==="knowledge"||v==="commercial"||v==="supplements"||v==="library"?"resources":v==="compare"?"dest":v;
export function recommendedModule(completed:readonly ModuleId[],review:readonly ModuleId[],signals:LearningSignal|null):{id:ModuleId;reason:"review"|"documents"|"corrections"|"sequence"}|null{
 const retry=moduleIds.find(id=>review.includes(id)&&!completed.includes(id));if(retry)return {id:retry,reason:"review"};
 if(signals&&signals.replacements>=2&&!completed.includes("documents"))return {id:"documents",reason:"documents"};
 if(signals&&signals.openCorrections>0&&!completed.includes("corrections"))return {id:"corrections",reason:"corrections"};
 const next=moduleIds.find(id=>!completed.includes(id));return next?{id:next,reason:"sequence"}:null;
}
export function parseAcademyView(v:unknown):AcademyView{return typeof v==="string"&&["training","dest","lab","sim","workshops","resources","knowledge","assessment","commercial","compare","supplements","library"].includes(v)?v as AcademyView:"training"}
