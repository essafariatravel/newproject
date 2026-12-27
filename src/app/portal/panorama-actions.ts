"use server";

import {cookies} from "next/headers";
import {requireAgencyUser} from "@/lib/auth";
import {activeVisaOptions, listAllDocuments, searchCaseSuggestions} from "@/lib/queries";
import {getUiLocale, localizedStatusName} from "@/lib/ui-i18n";
import {countryName} from "@/lib/country-names";
import {configName} from "@/lib/config-localization";
import {hasPermission,requirePermission} from "@/lib/rbac";
import {AGENCY_PREF_COOKIE,cleanPrefs} from "@/lib/agency-preference-values";
import {readAgencyPrefs} from "@/lib/agency-preferences";
import {directory} from "@/lib/traveller-hub";
import {hubEnabled} from "@/lib/traveller-hub-policy";
import {previewExceedsLimit} from "@/lib/document-preview-limits";
import {supportsDocumentPreview} from "./applications/document-preview-blob";
import {caseQueryFilters} from "./applications/case-workspace";
import {commonAliases} from "./destination-aliases";
import {rankDestinations} from "./dashboard-search";
import {formatAmount} from "@/lib/format";

export async function updateShortcuts(ids:string[]){
  const actor=await requireAgencyUser();
  requirePermission(actor,"applications.create");
  if(!Array.isArray(ids)||ids.length>4)return false;
  const [prefs,options]=await Promise.all([readAgencyPrefs(actor.id),activeVisaOptions()]);
  const next=cleanPrefs({...prefs,favorites:ids});
  const valid=new Set(options.map(o=>o.countryId));
  if(next.favorites.length!==ids.length||next.favorites.some(id=>!valid.has(id)))return false;
  (await cookies()).set(AGENCY_PREF_COOKIE,JSON.stringify({...next,scope:actor.id}),{
    httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/portal",maxAge:31536000
  });
  return true;
}

export type SearchItem={
  id:string;title:string;detail?:string;href:string;icon?:string;
  file?:{id:string;name:string;mime:string;scope:string;preview:boolean};
};
// The agency is derived from the session. Queries, matches and file metadata
// are never stored in URLs, persistent browser storage, or a shared cache.
export async function searchWorkspace(term:string):Promise<{items:SearchItem[];partial:boolean}>{
  const user=await requireAgencyUser();
  if(!user.agencyId||typeof term!=="string"||term.length>80||term.trim().length<3||!/[\p{L}\p{N}]/u.test(term))
    return {items:[],partial:false};
  const locale=await getUiLocale(), q=term.trim();
  const label={
    fr:{person:"Voyageur",file:"Pièce",visa:"Visa"},
    en:{person:"Traveller",file:"Document",visa:"Visa"},
    ar:{person:"مسافر",file:"وثيقة",visa:"تأشيرة"}
  }[locale];
  const cases=async()=> (await searchCaseSuggestions(user,caseQueryFilters({q,sort:"recent"}))).map(r=>({
    id:r.id,icon:"cases",title:r.applicantSummary??"—",detail:r.reference+" · "+localizedStatusName(r.statusCode,r.statusName,locale),
    href:"/portal/applications/"+encodeURIComponent(r.id)
  }));
  async function people():Promise<SearchItem[]>{
    if(!hubEnabled()||!hasPermission(user,"applicants.view.all"))return [];
    const result=await directory(user,q,1,"all");
    return result.rows.slice(0,4).map(r=>({id:r.id,icon:"groups",title:r.name,detail:label.person+" · "+r.reference,href:"/portal/applicants/"+encodeURIComponent(r.id)}));
  }
  async function documents():Promise<SearchItem[]>{
    if(!hasPermission(user,"documents.view.all")||!user.agencyId)return [];
    const result=await listAllDocuments({agencyId:user.agencyId,q:q.replace(/[\\%_]/g,"\\$&"),page:1});
    return result.rows.slice(0,4).map(({doc,applicationReference})=>({
      id:doc.id,icon:"documents",title:doc.originalFilename,detail:label.file+" · "+applicationReference,
      href:"/portal/applications/"+encodeURIComponent(doc.applicationId)+"?tab=documents",
      file:{id:doc.id,name:doc.originalFilename,mime:doc.mimeType,scope:doc.applicationId,
        preview:supportsDocumentPreview(doc.mimeType)&&!previewExceedsLimit(doc.sizeBytes)}
    }));
  }
  async function visas():Promise<SearchItem[]>{
    if(!hasPermission(user,"applications.create"))return [];
    const options=(await activeVisaOptions()).map(p=>{
      const iso=(p.countryIso2??"").toUpperCase();
      return {id:p.id,iso,name:countryName({name:p.countryName,iso2:iso},locale),aliases:[p.countryName,configName(p,locale),...(commonAliases[iso]??[])],p};
    });
    const lookup=new Map(options.map(item=>[item.id,item.p]));
    return rankDestinations(options,q).slice(0,4).flatMap(r=>{
      const p=lookup.get(r.id);
      return p?[{id:p.id,icon:"new",title:r.name+" · "+configName(p,locale),detail:label.visa+" · "+formatAmount(p.fee,"DZD",locale),
        href:"/portal/applications/new?destination="+encodeURIComponent(p.countryId)+"&programme="+encodeURIComponent(p.id)}]:[];
    });
  }
  const sections=await Promise.allSettled([visas(),cases(),people(),documents()]);
  const items:SearchItem[]=[];
  for(const entry of sections)if(entry.status==="fulfilled")items.push(...entry.value);
  return {items,partial:sections.some(section=>section.status==="rejected")};
}
