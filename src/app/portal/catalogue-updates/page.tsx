import Link from "next/link";
import {portalPageUser} from "@/lib/page-auth";
import {getUiLocale} from "@/lib/ui-i18n";
import {readCatalogueChanges} from "@/lib/catalogue-changes";
import {operationalCopy} from "@/lib/operational-copy";
import {countryName} from "@/lib/country-names";
import {configName} from "@/lib/config-localization";
import "./updates.css";
import {hasPermission} from "@/lib/rbac";
import {formatAmount, formatVisaProcessingDays} from "@/lib/format";
import {algeriaToday} from "@/lib/travel-deadline";
import {canAccessGroups} from "@/lib/group-access";
import {CatalogueHeading,CatalogueTimeline,type TimelineRow} from "./catalogue-timeline";
export const dynamic="force-dynamic";
export default async function CatalogueUpdates(){
 const actor=await portalPageUser();
 const mayStart=hasPermission(actor,"applications.create");
 const locale=await getUiLocale(),copy=operationalCopy[locale];
 const data=await readCatalogueChanges().catch(()=>null);
 const programmes=new Map((data?.programmes??[]).map(p=>[p.id,p]));
 const rows:TimelineRow[]=[];
 const shortDate=new Intl.DateTimeFormat(locale,{day:"numeric",month:"short",timeZone:"Africa/Algiers"});
 const dateFormat=new Intl.DateTimeFormat(locale,{dateStyle:"long",timeZone:"Africa/Algiers"});
 for(const change of data?.changes??[]){
  const p=programmes.get(change.programmeId);if(!p)continue;
  const value=(v:string|undefined)=>{
   if(change.kind==="price")return v===undefined?"—":formatAmount(v,"DZD",locale);
   const limits=/^(\d+)–(\d+)$/.exec(v??"");
   return limits?formatVisaProcessingDays(p.code,Number(limits[1]),Number(limits[2]),locale):"—";
  };
  rows.push({
   id:change.id,kind:change.kind,
   country:countryName({name:p.countryName,iso2:p.countryIso2},locale),iso:p.countryIso2??"",
   programme:configName(p,locale),day:algeriaToday(change.at),dayLabel:dateFormat.format(change.at),dayShort:shortDate.format(change.at),
   before:value(change.before),after:value(change.after),
   currentPrice:formatAmount(p.fee,"DZD",locale),
   currentTime:formatVisaProcessingDays(p.code,p.minDays,p.maxDays,locale),
   href:mayStart?"/portal/applications/new?destination="+encodeURIComponent(p.countryId)+"&programme="+encodeURIComponent(p.id):""
  });
 }
 const labels={
   fr:{none:"Aucun changement ces 30 derniers jours",body:"Les tarifs, délais et pièces demandées sont indiqués pour chaque visa au début de la demande.",start:"Consulter les visas disponibles",retry:"Réessayer"},
   en:{none:"No changes in the last 30 days",body:"You can check the fees, processing times and documents for each visa when you start an application.",start:"Browse available visas",retry:"Try again"},
   ar:{none:"لا تغييرات خلال آخر 30 يومًا",body:"يمكنكم الاطلاع على الأسعار والآجال والوثائق المطلوبة لكل تأشيرة عند بدء الطلب.",start:"تصفح التأشيرات المتاحة",retry:"إعادة المحاولة"},
 }[locale];
 return <section className="ops-catalogue" dir={locale==="ar"?"rtl":"ltr"}>
 <CatalogueHeading locale={locale} group={mayStart&&canAccessGroups(actor)&&!!data?.programmes.length}/>
 {!data?<div className="catalogue-state"><p role="alert">{copy.unavailable}</p>
   <a href="/portal/catalogue-updates">{labels.retry}</a></div>
  :rows.length?<CatalogueTimeline rows={rows} locale={locale}/>
  :<div className="catalogue-state">
    <h2>{labels.none}</h2>
    {mayStart?<><p>{labels.body}</p><Link href="/portal?start=visa" prefetch={false}>{labels.start} <span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link></>:<p>{copy.history}</p>}
  </div>}
 </section>
}
