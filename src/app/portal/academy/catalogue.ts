import {activeVisaOptions} from "@/lib/queries";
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
 const options=await activeVisaOptions(),requirements=await listRequirementsForVisaTypes(options.map(v=>v.id)),countries=new Map<string,AcademyCountry>();
 for(const v of options){let c=countries.get(v.countryId);if(!c){c={id:v.countryId,name:countryName({name:v.countryName,iso2:v.countryIso2},locale),iso:v.countryIso2,programs:[]};countries.set(v.countryId,c)}
 c.programs.push({id:v.id,name:configName(v,locale),minDays:v.minDays,maxDays:v.maxDays,version:v.ruleVersion,evidence:visaEvidence(v.ruleGovernance,algeriaToday(new Date())),requirements:(requirements[v.id]??[]).map(r=>({id:r.documentTypeId,name:(locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null)?.trim()||localizedDocTypeName(r.code,r.name,locale),required:r.required}))});}
 return [...countries.values()].sort((a,b)=>a.name.localeCompare(b.name,locale));
 }catch{return null}
}
