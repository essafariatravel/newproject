import Link from "next/link";
import { operationalCopy } from "@/lib/operational-copy";
import { HomeCaseList } from "./home-case-list";
import { and, count, eq, inArray, isNotNull, max, sql } from "drizzle-orm";
import { qualifiedTable } from "@/lib/database-schema";
import { capacity } from "./dashboard-smart";
import { HomeDestinations } from "./home-destinations";
import { readInAppPreference } from "@/lib/growth-2027-partners";
import { HomeEditorial } from "./home-editorial";
import { HomeResume } from "./home-case-tools";
import { detailLink } from "./applications/case-workspace";
import { db } from "@/lib/db";
import { applications } from "@/db/schema";
import { portalPageUser } from "@/lib/page-auth";
import { activeVisaOptions, agencyDashboard } from "@/lib/queries";
import { listRequirementsForVisaTypes } from "@/lib/requests";
import { formatAmount } from "@/lib/format";
import { EmptyState } from "@/components/ui";
import { getUiLocale, localizedDocTypeName } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { countryName } from "@/lib/country-names";
import { configName, configDescription } from "@/lib/config-localization";
import { hasPermission } from "@/lib/rbac";
import { hubEnabled } from "@/lib/traveller-hub-policy";
import { CountryFlag } from "./dashboard-interactions";
import { coreTimed } from "@/lib/core-timing";
import { readAgencyPrefs } from "@/lib/agency-preferences";
import { prioritizeFavorites } from "@/lib/agency-preference-values";
import "./dashboard.css";
import styles from "./home-workspace.module.css";

export const dynamic = "force-dynamic";

export default async function PortalDashboardPage() {
 const user=await portalPageUser();
 const [prefs,locale]=await Promise.all([readAgencyPrefs(user.id),getUiLocale()]);
 const ct=contentT(locale);
 const [data,options,usage]=await coreTimed("agency.dashboard.read",()=>Promise.all([
  agencyDashboard(user.agencyId, user.id),activeVisaOptions(),
  // Read only, authenticated tenant scope; count actual submissions, not drafts or clicks.
  db.select({countryId:applications.countryId,total:count(),lastUsed:max(applications.submittedAt)})
    .from(applications).where(and(eq(applications.agencyId,user.agencyId),isNotNull(applications.submittedAt)))
    .groupBy(applications.countryId).catch(()=>{console.warn("Dashboard destination ranking unavailable");return [];})
 ]));
 const regionAliases=new Map<string,string[]>();
 const commonAliases:Record<string,string[]>={AE:["Dubai","Dubaï","Abu Dhabi","UAE","EAU","دبي","أبو ظبي"],TR:["Turkey","Türkiye","Turkiye"],GB:["UK","United Kingdom","Royaume-Uni","Grande-Bretagne"],US:["USA","États-Unis","United States"],CN:["China","PRC"],KR:["South Korea","Corée du Sud"]};
 const destinations=[...new Map(options.map(o=>[o.countryId,o])).values()].map(o=>{
  const iso=(o.countryIso2??"").toUpperCase();
  if(!regionAliases.has(iso))regionAliases.set(iso,/^[A-Z]{2}$/.test(iso)?(["fr","en","ar"] as const).map(lang=>countryName({name:o.countryName,iso2:iso},lang)).concat(commonAliases[iso]??[]):[]);
  return {id:o.countryId,name:countryName({name:o.countryName,iso2:iso},locale),iso,aliases:[o.countryName,...(regionAliases.get(iso)??[])]};
 });
 destinations.sort((a,b)=>a.name.localeCompare(b.name,locale));
 const usageByCountry=new Map(usage.map(row=>[row.countryId,row]));
 const lastUsed=(id:string)=>{const value=usageByCountry.get(id)?.lastUsed;return value?new Date(value).getTime()||0:0;};
 const shortcutIds=[...destinations].sort((a,b)=>(usageByCountry.get(b.id)?.total??0)-(usageByCountry.get(a.id)?.total??0)||lastUsed(b.id)-lastUsed(a.id)||a.name.localeCompare(b.name,locale)).slice(0,4).map(o=>o.id);
 const {totals,wallet}=data;
 const canTopup=hasPermission(user,"transactions.view.own") && user.role==="AGENCY_ADMIN";
 const moreLabel={fr:"Plus",en:"More",ar:"المزيد"}[locale];
 const shortcuts={fr:"Destinations suggérées",en:"Suggested destinations",ar:"الوجهات المقترحة"}[locale];

 const opening={fr:"Ouverture de la demande…",en:"Opening application…",ar:"جارٍ فتح الطلب…"}[locale];
 const topup={fr:"Recharger",en:"Top up",ar:"شحن المحفظة"}[locale];
 const formattedBalance=formatAmount(wallet.balance,wallet.currency,locale);
 const searchLabel={fr:"Où se rend votre voyageur ?",en:"Where is your traveller going?",ar:"ما وجهة مسافركم؟"}[locale];
 const copy={
 fr:{none:"Aucune destination disponible",noMatch:"Aucune destination trouvée",destinationSearch:"Rechercher un pays…",choose:"Choisir une destination",all:"Toutes les destinations"},
 en:{none:"No destinations available",noMatch:"No matching destination",destinationSearch:"Search a country…",choose:"Choose a destination",all:"All destinations"},
 ar:{none:"لا توجد وجهات متاحة",noMatch:"لا توجد وجهة مطابقة",destinationSearch:"ابحث عن دولة…",choose:"اختر وجهة",all:"جميع الوجهات"}
 }[locale];
 const smartCopy={
 fr:{walletCapacity:"Capacité de réservation",walletHint:"Estimation au tarif du programme payant le moins cher de chaque destination, hors ajustements.",insufficient:"Solde insuffisant pour les programmes payants disponibles.",campaignTitle:"Vos visas : "},
 en:{walletCapacity:"Booking capacity",walletHint:"Estimate using the lowest priced paid programme per destination, before adjustments.",insufficient:"Insufficient balance for available paid programmes.",campaignTitle:"Your visas: "},
 ar:{walletCapacity:"قدرة الحجز",walletHint:"تقدير حسب أقل سعر للبرامج المدفوعة لكل وجهة قبل أي تعديلات.",insufficient:"الرصيد غير كافٍ للبرامج المدفوعة المتاحة.",campaignTitle:"تأشيراتكم: "}
 }[locale];
 const recent=data.recentApplications;
 const pendingRows=recent.length?await db.select({id:applications.id,pending:sql<boolean>`exists(select 1 from ${sql.raw(qualifiedTable("application_cancellation_requests"))} r where r.application_id=${applications.id} and r.status='PENDING')`}).from(applications).where(and(eq(applications.agencyId,user.agencyId),inArray(applications.id,recent.map(r=>r.app.id)))).catch(()=>[]):[];
 const pendingIds=new Set(pendingRows.filter(r=>r.pending).map(r=>r.id));
 const walletCapacity=capacity(wallet.balance,options.map(v=>v.fee));
 const hasFreeProgramme=options.some(v=>Number(v.fee)===0);
 const lowWallet=!!walletCapacity&&walletCapacity.count===0&&!hasFreeProgramme;
 const capacityRows=shortcutIds.flatMap(id=>{const destination=destinations.find(d=>d.id===id);const value=capacity(wallet.balance,options.filter(v=>v.countryId===id).map(v=>v.fee));return destination&&value?[{destination,value}]:[]});
 const habitual=destinations.find(d=>(usageByCountry.get(d.id)?.total??0)>0&&d.id===shortcutIds[0]);
 const canCreate=hasPermission(user,"applications.create"),canWallet=hasPermission(user,"wallet.view.own"),canUpload=hasPermission(user,"documents.upload.own");
 const h={
  fr:{hello:"Bonjour",workspace:"Votre espace de travail",messages:"Notifications de messages non lues",resume:"Reprendre le brouillon",drafts:"Brouillons",active:"Dossiers actifs",all:"Voir tout",noCases:"Votre première demande commence par une destination.",view:"Consulter",wallet:"Votre portefeuille",follow:"Suivi des dossiers"},
  en:{hello:"Hello",workspace:"Your workspace",messages:"Unread message notifications",resume:"Resume draft",drafts:"Drafts",active:"Active applications",all:"View all",noCases:"Your first application starts with a destination.",view:"View",wallet:"Your wallet",follow:"Application tracking"},
  ar:{hello:"مرحبًا",workspace:"مساحة عملكم",messages:"إشعارات رسائل غير مقروءة",resume:"متابعة المسودة",drafts:"المسودات",active:"الطلبات النشطة",all:"عرض الكل",noCases:"ابدؤوا طلبكم الأول باختيار وجهة.",view:"عرض",wallet:"محفظتكم",follow:"متابعة الطلبات"}
 }[locale];
 const programmes=options.map(v=>({id:v.id,code:v.code,countryId:v.countryId,name:configName(v,locale),description:configDescription(v,locale),fee:String(v.fee),minDays:Number(v.minDays??0),maxDays:Number(v.maxDays??0)}));
 const programmeRequirements:Record<string,{id:string;name:string;required:boolean;notes:string|null}[]|null>={};
 if(canCreate){
  const grouped=await coreTimed("agency.catalogue.requirements",()=>listRequirementsForVisaTypes(programmes.map(p=>p.id))).catch(()=>null);
  for(const p of programmes)programmeRequirements[p.id]=grouped?(grouped[p.id]??[]).map(r=>({id:r.documentTypeId,name:(locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null)?.trim()||localizedDocTypeName(r.code,r.name,locale),required:r.required,notes:r.notes??null})):null;
 }
 const agencyDisplay=user.agencyName?.trim().replace(/[;,]+$/u,"").trim();
 const travellers=hubEnabled() && hasPermission(user,"applicants.view.all");
 const today=new Intl.DateTimeFormat(({fr:"fr-DZ",en:"en-GB",ar:"ar-DZ"})[locale],{
   timeZone:"Africa/Algiers",weekday:"long",day:"numeric",month:"long",year:"numeric",
 }).format(new Date());
 const ui={fr:{news:"Nouveauté · Espace agence",newsTitle:"Vos dossiers, plus rapides à gérer.",newsBody:"Aperçus instantanés, actions ciblées et recherche universelle.",newsCta:"Découvrir les dossiers",catalog:"Programmes visa",catalogTitle:"Préparez le prochain départ.",catalogBody:"Explorez les programmes disponibles et leurs délais.",catalogCta:"Voir les programmes",estimate:"Capacité estimée",unit:"dossiers"},en:{news:"New · Agency workspace",newsTitle:"Manage your applications faster.",newsBody:"Quick previews, focused actions and universal search.",newsCta:"Explore applications",catalog:"Visa programmes",catalogTitle:"Prepare the next departure.",catalogBody:"Explore available programmes and processing times.",catalogCta:"View programmes",estimate:"Estimated capacity",unit:"applications"},ar:{news:"جديد · مساحة الوكالة",newsTitle:"أديروا طلباتكم بسرعة أكبر.",newsBody:"معاينة سريعة وإجراءات مباشرة وبحث شامل.",newsCta:"استكشاف الطلبات",catalog:"برامج التأشيرات",catalogTitle:"استعدوا للرحلة القادمة.",catalogBody:"استكشفوا البرامج المتاحة ومدد المعالجة.",catalogCta:"عرض البرامج",estimate:"القدرة التقديرية",unit:"طلبات"}}[locale];
 const editorial=[{id:"workspace-20261125",label:ui.news,title:ui.newsTitle,body:ui.newsBody,cta:ui.newsCta,href:"/portal/applications"},...(canCreate&&programmes.length?[{id:"visa-programmes",label:ui.catalog,title:habitual?smartCopy.campaignTitle+habitual.name:ui.catalogTitle,body:ui.catalogBody,cta:ui.catalogCta,href:habitual?"/portal/applications/new?destination="+encodeURIComponent(habitual.id):"/portal/applications/new",image:"/images/travel/dulles-terminal.webp"}]:[])];
 const commercialConsent=canCreate&&await readInAppPreference(user).catch(()=>false);
 const favoriteRank=new Map(prefs.favorites.map((id,i)=>[id,i]));
 const suggestions=commercialConsent?destinations.filter(d=>!(usageByCountry.get(d.id)?.total??0)).sort((a,b)=>(favoriteRank.get(a.id)??999)-(favoriteRank.get(b.id)??999)||a.name.localeCompare(b.name,locale)||a.id.localeCompare(b.id)).slice(0,3):[];
 const growthCopy={fr:{title:"Destinations à découvrir",note:"Destinations non utilisées, favoris en priorité.",settings:"Préférences"},en:{title:"Destinations to discover",note:"Unused destinations, favourites first.",settings:"Preferences"},ar:{title:"وجهات للاكتشاف",note:"وجهات غير مستخدمة، المفضلة أولا.",settings:"التفضيلات"}}[locale];
 const usualCapacity=habitual?capacityRows.find(r=>r.destination.id===habitual.id):undefined;
 const draft = canCreate ? data.drafts[0] : undefined;
 const draftsHref = "/portal/applications?status=DRAFT&sort=recent";
 const arrow = <span className="dash-arrow" aria-hidden="true">→</span>;
 return <div className={`essafaria-dashboard smart-home ${styles.workspace}`} dir={locale==="ar"?"rtl":"ltr"}>
  <div className={styles.departures}>
  <header className={`dash-title ${styles.welcome}`}>
    <span className={styles.panorama} aria-hidden="true" />
    <div>
      <span className={styles.today}>{today}</span>
      <h1>{agencyDisplay?<>{h.hello}{locale==="ar"?"، ":", "}<bdi>{agencyDisplay}</bdi></>:h.workspace}</h1>
      {totals.total > 0 ? <Link className="home-active" href="/portal/applications?queue=active">
        <strong><bdi>{totals.active}</bdi></strong> {h.active} {arrow}
      </Link> : <p>{h.noCases}</p>}
    </div>
  </header>

  <div className="home-operational" data-wallet={canWallet}>
   <div className="home-actions">
    {canCreate?<section className="dash-command home-destination" aria-label={ct("Create application")}><HomeDestinations programmes={programmes} requirements={programmeRequirements} scope={user.id+":"+user.agencyId} balance={canWallet?String(wallet.balance):""} canTopup={canTopup} options={destinations} shortcutIds={prioritizeFavorites(prefs.favorites,shortcutIds,destinations.map(d=>d.id))} locale={locale} labels={{title:searchLabel,choose:copy.choose,search:copy.destinationSearch,none:copy.none,noMatch:copy.noMatch,all:copy.all,shortcuts,opening}}/></section>:null}
    {data.unreadMessages>0 && <Link className="home-action-row" href="/portal/applications?focus=unread">
      <span className="home-message-dot" aria-hidden="true"/>
      <strong>{h.messages}</strong>
      <span className="home-action-cta"><bdi>{data.unreadMessages}</bdi> {arrow}</span>
    </Link>}
    {draft && <div className={styles.draft}>
      <Link className="home-action-row" href={detailLink(draft.app.id,draftsHref)}>
        <CountryFlag iso={draft.countryIso2 ?? ""}/>
        <span>
          <strong>{h.resume}</strong>
          <small>
            <bdi>{countryName({name:draft.app.countryName,iso2:draft.countryIso2},locale)}</bdi>
            {" · "}<bdi>{draft.applicantSummary || draft.app.reference}</bdi>
          </small>
        </span>
        <span className="home-action-cta">{arrow}</span>
      </Link>
      {totals.drafts>1 && <Link href={draftsHref}>{h.drafts} <bdi>{totals.drafts}</bdi> {arrow}</Link>}
    </div>}
    <HomeResume scope={user.id+":"+user.agencyId} locale={locale} exclude={draft?.app.id}
      knownCases={recent.map(r=>({id:r.app.id,name:r.applicantSummary}))}/>
   </div>
   {canWallet && <section className="home-wallet" aria-label={h.wallet}>
    <div className="home-section-heading"><h2>{h.wallet}</h2><Link href="/portal/wallet">{h.view} {arrow}</Link></div>
    <div className="dash-metric dash-wallet">
      <span>{{fr:"Solde disponible",en:"Available balance",ar:"الرصيد المتاح"}[locale]}</span>
      <div className={styles.balance}>
        <strong><bdi className="dash-wallet-number">{formattedBalance.replace(/ DZD$/,"")}{formattedBalance.endsWith(" DZD")?<span className="dash-currency">DZD</span>:null}</bdi></strong>
        {canTopup && <div className="dash-wallet-actions"><Link href="/portal/wallet#topup" className="dash-topup">+ {topup}</Link></div>}
      </div>
      {lowWallet && <p className="dash-wallet-warning">{smartCopy.insufficient}</p>}
      {usualCapacity && !lowWallet && <p className="home-wallet-estimate">
        <span>{ui.estimate}</span><strong><bdi>{usualCapacity.value.count} {ui.unit}</bdi> · {usualCapacity.destination.name}</strong>
      </p>}
      {capacityRows.length>0 && <details className="dash-capacity">
        <summary>{smartCopy.walletCapacity}</summary>
        <div className="dash-capacity-panel">
          <p>{smartCopy.walletHint}</p>
          {capacityRows.map(({destination,value})=><div key={destination.id}>
            <span>{destination.name} · <bdi>{formatAmount(value.minimum,"DZD",locale)}</bdi></span><strong>{value.count}</strong>
          </div>)}
        </div>
      </details>}
    </div>
   </section>}
  </div>

  </div>

  <section className="dash-section dash-recent" aria-labelledby="dash-recent">
    <div className="dash-section-heading">
      <h2 id="dash-recent">{h.follow}</h2>
      <div className="dash-recent-actions">
        <Link href="/portal/applications">{h.all} {arrow}</Link>
        <details className="dash-more">
          <summary>{moreLabel}<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></summary>
          <div className="dash-more-panel">
            <Link href="/portal/documents">{ct("Documents")}</Link>
            {travellers && <Link href="/portal/applicants">{ct("Applicants")}</Link>}
          </div>
        </details>
      </div>
    </div>
    {recent.length ? <HomeCaseList locale={locale} data={data} canUpload={canUpload} pendingIds={pendingIds}/>
      : <EmptyState title={ct("No applications yet")} body={ct("Submit your first visa application to see it tracked here.")}
          action={canCreate?<Link href="/portal/applications/new" className="btn-primary">{ct("Create application")}</Link>:undefined}/>}
  </section>

  <Link className="ops-catalogue-entry" href="/portal/catalogue-updates">{operationalCopy[locale].allUpdates} {arrow}</Link>
  <HomeEditorial locale={locale} items={editorial}/>
  {suggestions.length?<section className="home-decisions" aria-label={growthCopy.title}><div className="home-section-heading"><h2>{growthCopy.title}</h2><Link href="/portal/partners">{growthCopy.settings} {arrow}</Link></div><p className="text-sm text-slate-600">{growthCopy.note}</p>{suggestions.map(d=><Link key={d.id} className="home-action-row" href={"/portal/applications/new?destination="+encodeURIComponent(d.id)}><CountryFlag iso={d.iso}/><strong>{d.name}</strong><span className="home-action-cta">{arrow}</span></Link>)}</section>:null}
 </div>;
}
