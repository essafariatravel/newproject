import {activeVisaOptions} from "@/lib/queries";
import {db} from "@/lib/db";
import {visaTypes} from "@/db/schema";
import {inArray} from "drizzle-orm";
import {listRequirementsForVisaTypes} from "@/lib/requests";
import {countryName} from "@/lib/country-names";
import {configName} from "@/lib/config-localization";
import {localizedDocTypeName} from "@/lib/ui-i18n";
import {visaEvidence} from "./visa-provenance";
import {algeriaToday} from "@/lib/travel-deadline";
import type {Locale} from "./curriculum";
import type {AcademyCatalogue,AcademyCountry} from "./operational-model";
export async function loadAcademyCatalogue(locale:Locale):Promise<AcademyCatalogue>{
 try{
 const options=await activeVisaOptions(),ids=options.map(v=>v.id);if(!ids.length)return [];
 const [requirements,evidenceRows]=await Promise.all([listRequirementsForVisaTypes(ids),db.select({id:visaTypes.id,version:visaTypes.ruleVersion,evidence:visaTypes.ruleGovernance}).from(visaTypes).where(inArray(visaTypes.id,ids)).catch(()=>[])]);const evidence=new Map(evidenceRows.map(v=>[v.id,v])),countries=new Map<string,AcademyCountry>(),today=algeriaToday(new Date());
 for(const v of options){let c=countries.get(v.countryId);if(!c){c={id:v.countryId,name:countryName({name:v.countryName,iso2:v.countryIso2},locale),iso:v.countryIso2,programs:[]};countries.set(v.countryId,c)}
 c.programs.push({id:v.id,name:configName(v,locale),minDays:v.minDays,maxDays:v.maxDays,version:evidence.get(v.id)?.version,evidence:visaEvidence(evidence.get(v.id)?.evidence,today),requirements:(requirements[v.id]??[]).map(r=>({id:r.documentTypeId,name:(locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null)?.trim()||localizedDocTypeName(r.code,r.name,locale),required:r.required}))});}
 return [...countries.values()].sort((a,b)=>a.name.localeCompare(b.name,locale));
 }catch{return null}
}
