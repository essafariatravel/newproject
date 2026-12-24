import {commonAliases} from "./destination-aliases";
import Link from "next/link";
import { and, count, eq, isNotNull, max } from "drizzle-orm";
import { HomeDestinations } from "./home-destinations";
import { TrackingPanel,type FollowCase } from "./home-tracking";
import { readCatalogueChanges } from "@/lib/catalogue-changes";
import { operationalCopy } from "@/lib/operational-copy";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { applications } from "@/db/schema";
import { portalPageUser } from "@/lib/page-auth";
import { activeVisaOptions, agencyDashboard } from "@/lib/queries";
import { listRequirementsForVisaTypes } from "@/lib/requests";
import { formatAmount } from "@/lib/format";
import { getUiLocale,localizedStatusName } from "@/lib/ui-i18n";
import { agencyDocumentName } from "./agency-document-name";
import { countryName } from "@/lib/country-names";
import { configName, configDescription } from "@/lib/config-localization";
import { hasPermission } from "@/lib/rbac";
import { canAccessGroups } from "@/lib/group-access";
import { GROUP_MAX } from "@/lib/group-policy";
import { coreTimed } from "@/lib/core-timing";
import { readAgencyPrefs } from "@/lib/agency-preferences";
import { prioritizeFavorites } from "@/lib/agency-preference-values";
import { destinationPhoto } from "./agency-destination";
import { capacity } from "./dashboard-smart";
import "./dashboard.css";
import "./home-agency.css";
import "./agency-start.css";

const text = {
 fr:{title:"Où part votre voyageur ?",follow:"Mon suivi",due:"Dossier à compléter",dues:"Dossiers à compléter",decisions:"Décisions récentes",continue:"Reprendre le brouillon",news:"Actualités visas",messages:"Messages non lus",wallet:"Portefeuille",fund:"Recharger",capacity:"Capacité estimée",details:"Nombre de demandes au tarif payant le plus bas, hors ajustements.",search:"Pays ou type de visa",empty:"Aucune destination disponible",miss:"Aucun résultat. Essayez un autre pays.",all:"Toutes les destinations",home:"Accueil de l’agence"},
 en:{title:"Where is your traveller going?",follow:"My applications",due:"Application to complete",dues:"Applications to complete",decisions:"Recent decisions",continue:"Resume draft",news:"Visa updates",messages:"Unread messages",wallet:"Wallet",fund:"Top up",capacity:"Estimated capacity",details:"Applications at the lowest paid rate before adjustments.",search:"Country or visa type",empty:"No destinations available",miss:"No matches. Try another country.",all:"All destinations",home:"Agency home"},
 ar:{title:"ما وجهة مسافركم؟",follow:"متابعة الطلبات",due:"طلب يحتاج إلى استكمال",dues:"طلبات تحتاج إلى استكمال",decisions:"أحدث القرارات",continue:"متابعة المسودة",news:"مستجدات التأشيرات",messages:"رسائل غير مقروءة",wallet:"المحفظة",fund:"شحن المحفظة",capacity:"القدرة التقديرية",details:"عدد الطلبات بأدنى تعرفة مدفوعة دون تعديلات.",search:"الدولة أو نوع التأشيرة",empty:"لا توجد وجهات متاحة",miss:"لا توجد نتائج. جربوا دولة أخرى.",all:"كل الوجهات",home:"الرئيسية"}
};
export const dynamic = "force-dynamic";

export default async function PortalDashboardPage() {
 const user=await portalPageUser();
 const [prefs,locale]=await Promise.all([readAgencyPrefs(user.id),getUiLocale()]);
 const [data,options,usage]=await coreTimed("agency.dashboard.read",()=>Promise.all([
  agencyDashboard(user.agencyId,user.id),activeVisaOptions(),
  // Read only, authenticated tenant scope; count actual submissions, not drafts or clicks.
  db.select({countryId:applications.countryId,total:count(),lastUsed:max(applications.submittedAt)})
    .from(applications).where(and(eq(applications.agencyId,user.agencyId),isNotNull(applications.submittedAt)))
    .groupBy(applications.countryId).catch(()=>{console.warn("Dashboard destination ranking unavailable");return [];})
 ]));
 const regionAliases=new Map<string,string[]>();
 const destinations=[...new Map(options.map(o=>[o.countryId,o])).values()].map(o=>{
  const iso=(o.countryIso2??"").toUpperCase();
  if(!regionAliases.has(iso))regionAliases.set(iso,/^[A-Z]{2}$/.test(iso)?(["fr","en","ar"] as const).map(lang=>countryName({name:o.countryName,iso2:iso},lang)).concat(commonAliases[iso]??[]):[]);
  return {id:o.countryId,name:countryName({name:o.countryName,iso2:iso},locale),iso,aliases:[o.countryName,...(regionAliases.get(iso)??[])]};
 });
 destinations.sort((a,b)=>a.name.localeCompare(b.name,locale));
 const usageByCountry=new Map(usage.map(row=>[row.countryId,row]));
 const lastUsed=(id:string)=>{const value=usageByCountry.get(id)?.lastUsed;return value?new Date(value).getTime()||0:0;};
 const {totals,wallet}=data;
 const canCreate=hasPermission(user,"applications.create");
 const canWallet=hasPermission(user,"wallet.view.own");
 const canTopup=canWallet&&hasPermission(user,"transactions.view.own")&&user.role==="AGENCY_ADMIN";
 const t=text[locale];
 const actionRequired=Number(totals.actionRequired??0);
 const draft=data.drafts[0]?.app;
 const scope=user.id+":"+user.agencyId;
 function card(r:typeof data.drafts[number]):FollowCase{
   return {id:r.app.id,name:r.applicantSummary??"—",reference:r.app.reference,
     country:countryName({name:r.app.countryName,iso2:r.countryIso2},locale),
     code:r.statusCode,status:localizedStatusName(r.statusCode,r.statusName,locale),href:"/portal/applications/"+encodeURIComponent(r.app.id)};
 }
 const follow=<nav className="p36-follow" aria-label={t.follow}>
   {actionRequired>0&&<Link data-kind="attention" href="/portal/applications?documents=requested&sort=earliest&work=1">
     <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M13 3H5v18h9M13 3l5 5v2m-5-7v5h5M9 12h3m-3 4h2m3 1 6-6 2 2-6 6-3 1z"/></svg>
     <bdi>{actionRequired}</bdi> {actionRequired===1?t.due:t.dues}
   </Link>}
   {data.recentDecisions.length>0&&<Link href="/portal/applications?focus=decision">
     <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M13 3H5v18h8M13 3l5 5v4m-5-9v5h5m-6 8 3 3 6-6"/></svg>{t.decisions}
   </Link>}
   {draft&&canCreate&&<Link href={"/portal/applications/"+encodeURIComponent(draft.id)}>{t.continue}</Link>}
   {data.unreadMessages>0&&<Link href="/portal/applications?focus=unread">{t.messages} · {data.unreadMessages}</Link>}
   <TrackingPanel scope={scope} locale={locale} total={actionRequired} unread={data.unreadMessages}
     canCreate={canCreate} canRead={hasPermission(user,"documents.view.all")}
     due={data.needsAttention.map(r=>({...card(r),href:card(r).href+"?tab=documents"+(r.requestId?"#request-"+encodeURIComponent(r.requestId):"")}))}
     stored={data.drafts.map(card)} decisions={data.recentDecisions.map(card)}
     known={data.recentApplications.map(r=>({id:r.app.id,name:r.applicantSummary}))}/>
 </nav>;
 const programmes=options.map(v=>({id:v.id,code:v.code,countryId:v.countryId,name:configName(v,locale),description:configDescription(v,locale),fee:String(v.fee),minDays:Number(v.minDays??0),maxDays:Number(v.maxDays??0)}));
 const programmeRequirements:Record<string,{id:string;name:string;required:boolean;notes:string|null}[]|null>={};
 if(canCreate){
  const grouped=await coreTimed("agency.catalogue.requirements",()=>listRequirementsForVisaTypes(programmes.map(p=>p.id))).catch(()=>null);
  for(const p of programmes)programmeRequirements[p.id]=grouped?(grouped[p.id]??[]).map(r=>({id:r.documentTypeId,name:agencyDocumentName(r.code,r.name,locale,locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null),required:r.required,notes:r.notes??null})):null;
 }

 // Prefer explicit favourites and real usage. Fill empty places only from the active catalogue.
 const photoIds=["CN","EG","ID","QA"].flatMap(iso=>destinations.filter(d=>d.iso===iso&&destinationPhoto(d.iso)).map(d=>d.id));
 const ranked=[...destinations].sort((a,b)=>(usageByCountry.get(b.id)?.total??0)-(usageByCountry.get(a.id)?.total??0)||lastUsed(b.id)-lastUsed(a.id));
 const photographed=ranked.filter(d=>destinationPhoto(d.iso)).map(d=>d.id);
 const shortlist=prioritizeFavorites(prefs.favorites,[...ranked.filter(d=>usageByCountry.has(d.id)).map(d=>d.id),...photoIds,...photographed,...ranked.map(d=>d.id)],destinations.map(d=>d.id));
 const previous=data.recentApplications.find(r=>r.app.submittedAt&&programmes.some(p=>p.id===r.app.visaTypeId));
 const capacityRows=shortlist.flatMap(id=>{
   const dest=destinations.find(d=>d.id===id);
   const rate=capacity(wallet.balance,programmes.filter(p=>p.countryId===id).map(p=>p.fee));
   return dest&&rate?[{dest,rate}]:[];
 });
 return <div className="p36-home" dir={locale==="ar"?"rtl":"ltr"} lang={locale}>
   {canCreate?<HomeDestinations programmes={programmes} requirements={programmeRequirements} scope={scope}
     balance={canWallet?String(wallet.balance):""} canTopup={canTopup} options={destinations} shortcutIds={shortlist} favorites={prefs.favorites.filter(id=>destinations.some(o=>o.id===id))}
     previousId={previous?.app.visaTypeId??undefined} limit={canAccessGroups(user)?GROUP_MAX:1}
     locale={locale} labels={t} follow={follow}/>:<><h1>{t.home}</h1>{follow}</>}
   <div className="p36-lower">
     <Suspense fallback={<Link href="/portal/catalogue-updates">{t.news} →</Link>}><LatestUpdate locale={locale}/></Suspense>
     {canWallet&&<div className="p36-money">
       <Link href="/portal/wallet">{t.wallet} <bdi>{formatAmount(wallet.balance,wallet.currency,locale)}</bdi></Link>
       {canTopup&&<Link href="/portal/wallet#topup">{t.fund}</Link>}
       {capacityRows.length>0&&<details>
         <summary>{t.capacity}</summary>
         <p>{t.details}</p>
         {capacityRows.map(({dest,rate})=><div key={dest.id}><span>{dest.name} · <bdi>{formatAmount(rate.minimum,"DZD",locale)}</bdi></span><bdi>{rate.count}</bdi></div>)}
       </details>}
     </div>}
   </div>
 </div>;
}

async function LatestUpdate({locale}:{locale:keyof typeof text}){
 const data=await readCatalogueChanges().catch(()=>null);
 const update=data?.changes[0];
 const p=update&&data?.programmes.find(o=>o.id===update.programmeId);
 return <Link className="pt-news" href={"/portal/catalogue-updates"+(p&&update?"#change-"+encodeURIComponent(update.id):"")}>
   <strong>{text[locale].news}</strong>
   {p&&update&&<span>{countryName({name:p.countryName,iso2:p.countryIso2},locale)} · {operationalCopy[locale][update.kind]}</span>}
   <span aria-hidden="true">→</span>
 </Link>;
}
