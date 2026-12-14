import Link from "next/link";
import { operationalCopy } from "@/lib/operational-copy";
import { deskTitles } from "@/lib/travel-desk";
import { and, count, eq, inArray, isNotNull, max, sql } from "drizzle-orm";
import { qualifiedTable } from "@/lib/database-schema";
import { capacity, caseAction } from "./dashboard-smart";
import { HomeDestinations } from "./home-destinations";
import { readInAppPreference } from "@/lib/growth-2027-partners";
import { HomeEditorial } from "./home-editorial";
import { HomeCasePreview, HomeResume } from "./home-case-tools";
import { caseDateTime } from "./applications/case-workspace";
import { db } from "@/lib/db";
import { applications } from "@/db/schema";
import { portalPageUser } from "@/lib/page-auth";
import { activeVisaOptions, agencyDashboard } from "@/lib/queries";
import { listRequirementsForVisaTypes } from "@/lib/requests";
import { formatAmount } from "@/lib/format";
import { EmptyState } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { getUiLocale, localizedStatusName, localizedDocTypeName } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { countryName } from "@/lib/country-names";
import { configName, configDescription } from "@/lib/config-localization";
import { hasPermission } from "@/lib/rbac";
import { CountryFlag } from "./dashboard-interactions";
import { coreTimed } from "@/lib/core-timing";
import { readAgencyPrefs } from "@/lib/agency-preferences";
import { prioritizeFavorites } from "@/lib/agency-preference-values";
import "./dashboard.css";

export const dynamic = "force-dynamic";

export default async function PortalDashboardPage() {
 const user=await portalPageUser();
 const [prefs,locale]=await Promise.all([readAgencyPrefs(user.id),getUiLocale()]);
 const ct=contentT(locale);
 const [data,options,usage]=await coreTimed("agency.dashboard.read",()=>Promise.all([
  agencyDashboard(user.agencyId,user.id),activeVisaOptions(),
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
 fr:{updates:"À découvrir",campaigns:"Actualités ESSAFARIA",pause:"Pause",play:"Reprendre",previous:"Précédente",next:"Suivante",show:"Afficher",none:"Aucune destination disponible",noMatch:"Aucune destination trouvée",destinationSearch:"Rechercher un pays…",choose:"Choisir une destination",all:"Toutes les destinations",ready:"Vous êtes à jour",attention:"Dossiers à vérifier",active:"Consulter",wallet:"Portefeuille",traveller:"Voyageur",destination:"Destination / visa",status:"Statut",updated:"Dernière mise à jour",find:"Nom ou référence du dossier",open:"Ouvrir",required:"Action requise",campaignTitle:["Vos visas, une seule plateforme.","Suivez chaque demande.","Vos échanges, au même endroit."],campaignBody:["Retrouvez les programmes disponibles pour vos voyageurs.","Consultez l’avancement de vos dossiers à tout moment.","Retrouvez vos conversations avec ESSAFARIA."],campaignCta:["Explorer les visas","Voir mes dossiers","Ouvrir les communications"]},
 en:{updates:"Discover",campaigns:"ESSAFARIA updates",pause:"Pause",play:"Resume",previous:"Previous",next:"Next",show:"Show",none:"No destinations available",noMatch:"No matching destination",destinationSearch:"Search a country…",choose:"Choose a destination",all:"All destinations",ready:"You’re up to date",attention:"Cases to review",active:"View",wallet:"Wallet",traveller:"Traveller",destination:"Destination / visa",status:"Status",updated:"Last updated",find:"Traveller name or reference",open:"Open",required:"Action required",campaignTitle:["Your visas. One platform.","Track every application.","All your conversations, together."],campaignBody:["Explore the available visa programmes for your travellers.","Check the progress of your applications at any time.","Find your conversations with ESSAFARIA."],campaignCta:["Explore visas","View applications","Open communications"]},
 ar:{updates:"اكتشف",campaigns:"مستجدات ESSAFARIA",pause:"توقف",play:"استئناف",previous:"السابق",next:"التالي",show:"عرض",none:"لا توجد وجهات متاحة",noMatch:"لا توجد وجهة مطابقة",destinationSearch:"ابحث عن دولة…",choose:"اختر وجهة",all:"جميع الوجهات",ready:"لا توجد إجراءات مطلوبة",attention:"طلبات تحتاج إلى مراجعة",active:"عرض الطلبات",wallet:"المحفظة",traveller:"المسافر",destination:"الوجهة / التأشيرة",status:"الحالة",updated:"آخر تحديث",find:"اسم المسافر أو المرجع",open:"فتح",required:"إجراء مطلوب",campaignTitle:["تأشيراتكم على منصة واحدة.","تابعوا كل طلب.","جميع مراسلاتكم في مكان واحد."],campaignBody:["استكشفوا برامج التأشيرات المتاحة لمسافريكم.","تابعوا تقدم طلباتكم في أي وقت.","اطلعوا على مراسلاتكم مع ESSAFARIA."],campaignCta:["استكشاف التأشيرات","عرض طلباتي","فتح المراسلات"]}
 }[locale];
 const actionRequired=totals.actionRequired??0;
 const smartCopy={
 fr:{attention:"À traiter",review:"Compléter les documents",all:"Voir les dossiers concernés",decision:"Consulter la décision",cancelled:"Consulter l’annulation",cancellation:"Annulation en attente",walletCapacity:"Capacité de réservation",walletHint:"Estimation au tarif du programme payant le moins cher de chaque destination, hors ajustements.",insufficient:"Solde insuffisant pour les programmes payants disponibles.",search:"Rechercher un dossier, un pays, une action…",suggest:"Accès directs",cases:"Dossiers",dest:"Destinations",loading:"Recherche…",empty:"Aucun résultat.",error:"Suggestions indisponibles. La recherche classique reste disponible.",searchAll:"Rechercher dans tous les dossiers",bank:"Coordonnées bancaires",topup:"Recharger le portefeuille",documents:"Documents",travellers:"Voyageurs",messages:"Messages",wallet:"Portefeuille",find:"Retrouver un dossier",preferred:"Vos destinations habituelles",campaignTitle:"Vos visas : ",campaignBody:"Consultez les programmes actuellement disponibles.",campaignCta:"Voir les programmes"},
 en:{attention:"Needs attention",review:"Complete documents",all:"View affected applications",decision:"View decision",cancelled:"View cancellation",cancellation:"Cancellation pending",walletCapacity:"Booking capacity",walletHint:"Estimate using the lowest priced paid programme per destination, before adjustments.",insufficient:"Insufficient balance for available paid programmes.",search:"Search applications, countries or actions…",suggest:"Quick access",cases:"Applications",dest:"Destinations",loading:"Searching…",empty:"No results.",error:"Suggestions unavailable. Standard search is still available.",searchAll:"Search all applications",bank:"Bank details",topup:"Top up wallet",documents:"Documents",travellers:"Travellers",messages:"Messages",wallet:"Wallet",find:"Find an application",preferred:"Your usual destinations",campaignTitle:"Your visas: ",campaignBody:"Explore currently available programmes.",campaignCta:"View programmes"},
 ar:{attention:"إجراءات مطلوبة",review:"استكمال الوثائق",all:"عرض الطلبات المعنية",decision:"عرض القرار",cancelled:"عرض الإلغاء",cancellation:"الإلغاء قيد الانتظار",walletCapacity:"قدرة الحجز",walletHint:"تقدير حسب أقل سعر للبرامج المدفوعة لكل وجهة قبل أي تعديلات.",insufficient:"الرصيد غير كافٍ للبرامج المدفوعة المتاحة.",search:"ابحث عن طلب أو دولة أو إجراء…",suggest:"وصول سريع",cases:"الطلبات",dest:"الوجهات",loading:"جارٍ البحث…",empty:"لا توجد نتائج.",error:"الاقتراحات غير متاحة. يمكن استخدام البحث العادي.",searchAll:"البحث في جميع الطلبات",bank:"البيانات البنكية",topup:"شحن المحفظة",documents:"الوثائق",travellers:"المسافرون",messages:"الرسائل",wallet:"المحفظة",find:"البحث عن طلب",preferred:"وجهاتكم المعتادة",campaignTitle:"تأشيراتكم: ",campaignBody:"اطلعوا على البرامج المتاحة حالياً.",campaignCta:"عرض البرامج"}
 }[locale];
 const attentionOrder=new Set(data.needsAttention.map(r=>r.app.id));
 const recent=[...data.recentApplications].sort((a,b)=>Number(attentionOrder.has(b.app.id))-Number(attentionOrder.has(a.app.id))).slice(0,3);
 const pendingRows=recent.length?await db.select({id:applications.id,pending:sql<boolean>`exists(select 1 from ${sql.raw(qualifiedTable("application_cancellation_requests"))} r where r.application_id=${applications.id} and r.status='PENDING')`}).from(applications).where(and(eq(applications.agencyId,user.agencyId),inArray(applications.id,recent.map(r=>r.app.id)))).catch(()=>[]):[];
 const pendingIds=new Set(pendingRows.filter(r=>r.pending).map(r=>r.id));
 const attentionIds=new Set(data.needsAttention.map(r=>r.app.id));
 const walletCapacity=capacity(wallet.balance,options.map(v=>v.fee));
 const hasFreeProgramme=options.some(v=>Number(v.fee)===0);
 const lowWallet=!!walletCapacity&&walletCapacity.count===0&&!hasFreeProgramme;
 const capacityRows=shortcutIds.flatMap(id=>{const destination=destinations.find(d=>d.id===id);const value=capacity(wallet.balance,options.filter(v=>v.countryId===id).map(v=>v.fee));return destination&&value?[{destination,value}]:[]});
 const habitual=destinations.find(d=>(usageByCountry.get(d.id)?.total??0)>0&&d.id===shortcutIds[0]);
 const records=(rows:typeof data.recentApplications,attention=false)=>(
  <div className="dash-records" role="table" aria-label={ct(attention?"Needs your attention":"Recent applications")}>
   <div className="dash-record-head" role="row"><span role="columnheader">{copy.traveller}</span><span role="columnheader">{copy.destination}</span><span role="columnheader">{copy.status}</span><span role="columnheader">{({fr:"Dernière activité",en:"Last activity",ar:"آخر نشاط"}[locale])}</span></div>
   {rows.map(row=>{const action=caseAction(row.statusCode,attention||attentionIds.has(row.app.id)||row.agencyNextAction==="Upload requested documents",pendingIds.has(row.app.id));const target=`/portal/applications/${row.app.id}${action==="documents"?"?tab=documents":action==="cancellation"?"#cancellation":""}`;return <div className="dash-record-row" role="row" key={row.app.id}>
    <span role="cell" className="dash-traveller"><Link className="dash-record-link" href={target} aria-label={`${copy.open} ${row.app.reference} — ${row.applicantSummary}`}><bdi>{row.applicantSummary}</bdi></Link><small><bdi>{row.app.reference}</bdi></small></span>
    <span role="cell" className="dash-destination"><CountryFlag iso={row.countryIso2??""}/><span><strong>{countryName({name:row.app.countryName,iso2:row.countryIso2},locale)}</strong><small>{configName({name:row.app.visaTypeName,nameFr:row.visaNameFr,nameAr:row.visaNameAr},locale)}</small></span></span>
    <span role="cell" className="dash-state" data-status={row.statusCode}><StatusBadge code={row.statusCode} name={row.statusName}/>{action!=="view"?<small className="dash-context-action"><Link className="home-row-action" href={action==="decision"?target+"#official-decision":target}>{action==="documents"?smartCopy.review:smartCopy[action]} <span aria-hidden="true">→</span></Link></small>:null}</span>
    <span role="cell" className="dash-updated"><span>{caseDateTime(row.caseActivity??row.app.updatedAt,locale)}</span><HomeCasePreview locale={locale} name={row.applicantSummary} reference={row.app.reference} destination={countryName({name:row.app.countryName,iso2:row.countryIso2},locale)} status={localizedStatusName(row.statusCode,row.statusName,locale)} activity={caseDateTime(row.caseActivity??row.app.updatedAt,locale)} href={action==="decision"?target+"#official-decision":target} action={action==="documents"||action==="decision"?action:"view"}/></span>
   </div>})}
  </div>
 );
 const canCreate=hasPermission(user,"applications.create"),canWallet=hasPermission(user,"wallet.view.own"),canUpload=hasPermission(user,"documents.upload.own");
 const h={fr:{hello:"Bonjour",workspace:"Votre espace de travail",today:"À traiter",decisions:"Décisions récentes",messages:"Notifications de messages non lues",resume:"Reprendre un dossier",draft:"Brouillon enregistré",active:"Dossiers actifs",all:"Voir tout",noAction:"Vous êtes à jour.",noCases:"Votre première demande commence par une destination.",complete:"Compléter",view:"Consulter",process:"Traiter la file",campaign:"Préparer le prochain départ",programme:"Programmes disponibles",wallet:"Votre portefeuille",recent:"Derniers dossiers"},en:{hello:"Hello",workspace:"Your workspace",today:"Needs attention",decisions:"Recent decisions",messages:"Unread message notifications",resume:"Resume a case",draft:"Saved draft",active:"Active applications",all:"View all",noAction:"You’re up to date.",noCases:"Your first application starts with a destination.",complete:"Complete",view:"View",process:"Process queue",campaign:"Prepare the next departure",programme:"Available programmes",wallet:"Your wallet",recent:"Recent applications"},ar:{hello:"مرحبًا",workspace:"مساحة عملكم",today:"إجراءات مطلوبة",decisions:"القرارات الأخيرة",messages:"إشعارات رسائل غير مقروءة",resume:"متابعة الطلب",draft:"مسودة محفوظة",active:"الطلبات النشطة",all:"عرض الكل",noAction:"لا توجد إجراءات مطلوبة.",noCases:"ابدؤوا طلبكم الأول باختيار وجهة.",complete:"استكمال",view:"عرض",process:"معالجة الطلبات",campaign:"استعدوا للرحلة القادمة",programme:"البرامج المتاحة",wallet:"محفظتكم",recent:"الطلبات الأخيرة"}}[locale];
 const requestName=(doc:typeof data.needsAttention[number]["requestDocument"])=>!doc?smartCopy.review:(doc.code==="MARRIAGE_CERTIFICATE"||/^marriage certificate$/i.test(doc.name.trim()))?({fr:"Acte de mariage",en:"Marriage certificate",ar:"عقد الزواج"}[locale]):(doc.code==="TRAVEL_INSURANCE"||/^travel insurance$/i.test(doc.name.trim()))?({fr:"Assurance voyage",en:"Travel insurance",ar:"تأمين السفر"}[locale]):configName(doc,locale);
 const programmes=options.map(v=>({id:v.id,code:v.code,countryId:v.countryId,name:configName(v,locale),description:configDescription(v,locale),fee:String(v.fee),minDays:Number(v.minDays??0),maxDays:Number(v.maxDays??0)}));
 const programmeRequirements:Record<string,{id:string;name:string;required:boolean;notes:string|null}[]|null>={};
 if(canCreate){
  const grouped=await coreTimed("agency.catalogue.requirements",()=>listRequirementsForVisaTypes(programmes.map(p=>p.id))).catch(()=>null);
  for(const p of programmes)programmeRequirements[p.id]=grouped?(grouped[p.id]??[]).map(r=>({id:r.documentTypeId,name:(locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null)?.trim()||localizedDocTypeName(r.code,r.name,locale),required:r.required,notes:r.notes??null})):null;
 }
 const recentIds=new Set(recent.map(r=>r.app.id)),decisionRows=data.recentDecisions.filter(r=>!recentIds.has(r.app.id));
 const agencyDisplay=user.agencyName?.trim().replace(/[;,]+$/u,"").trim();
 const ui={fr:{news:"Nouveauté · Espace agence",newsTitle:"Vos dossiers, plus rapides à gérer.",newsBody:"Aperçus instantanés, actions ciblées et recherche universelle.",newsCta:"Découvrir les dossiers",catalog:"Programmes visa",catalogTitle:"Préparez le prochain départ.",catalogBody:"Explorez les programmes disponibles et leurs délais.",catalogCta:"Voir les programmes",follow:"Votre suivi",last:"Dernier dossier consulté",estimate:"Capacité estimée",unit:"dossiers",allClear:"Aucune action requise"},en:{news:"New · Agency workspace",newsTitle:"Manage your applications faster.",newsBody:"Quick previews, focused actions and universal search.",newsCta:"Explore applications",catalog:"Visa programmes",catalogTitle:"Prepare the next departure.",catalogBody:"Explore available programmes and processing times.",catalogCta:"View programmes",follow:"Your activity",last:"Last viewed case",estimate:"Estimated capacity",unit:"applications",allClear:"No action required"},ar:{news:"جديد · مساحة الوكالة",newsTitle:"أديروا طلباتكم بسرعة أكبر.",newsBody:"معاينة سريعة وإجراءات مباشرة وبحث شامل.",newsCta:"استكشاف الطلبات",catalog:"برامج التأشيرات",catalogTitle:"استعدوا للرحلة القادمة.",catalogBody:"استكشفوا البرامج المتاحة ومدد المعالجة.",catalogCta:"عرض البرامج",follow:"متابعة الطلبات",last:"آخر طلب تمت معاينته",estimate:"القدرة التقديرية",unit:"طلبات",allClear:"لا توجد إجراءات مطلوبة"}}[locale];
 const editorial=[{id:"workspace-20261125",label:ui.news,title:ui.newsTitle,body:ui.newsBody,cta:ui.newsCta,href:"/portal/applications"},...(canCreate&&programmes.length?[{id:"visa-programmes",label:ui.catalog,title:habitual?smartCopy.campaignTitle+habitual.name:ui.catalogTitle,body:ui.catalogBody,cta:ui.catalogCta,href:habitual?"/portal/applications/new?destination="+encodeURIComponent(habitual.id):"/portal/applications/new",image:"/images/travel/dulles-terminal.webp"}]:[])];
 const commercialConsent=canCreate&&await readInAppPreference(user).catch(()=>false);
 const favoriteRank=new Map(prefs.favorites.map((id,i)=>[id,i]));
 const suggestions=commercialConsent?destinations.filter(d=>!(usageByCountry.get(d.id)?.total??0)).sort((a,b)=>(favoriteRank.get(a.id)??999)-(favoriteRank.get(b.id)??999)||a.name.localeCompare(b.name,locale)||a.id.localeCompare(b.id)).slice(0,3):[];
 const growthCopy={fr:{title:"Destinations à découvrir",note:"Destinations non utilisées, favoris en priorité.",settings:"Préférences"},en:{title:"Destinations to discover",note:"Unused destinations, favourites first.",settings:"Preferences"},ar:{title:"وجهات للاكتشاف",note:"وجهات غير مستخدمة، المفضلة أولا.",settings:"التفضيلات"}}[locale];
 const usualCapacity=habitual?capacityRows.find(r=>r.destination.id===habitual.id):undefined;
 return <div className="essafaria-dashboard smart-home" dir={locale==="ar"?"rtl":"ltr"}>
 <header className="dash-title home-heading"><div><h1>{agencyDisplay?<>{h.hello}, <bdi>{agencyDisplay}</bdi></>:h.workspace}</h1>{!totals.total?<p>{h.noCases}</p>:null}</div><Link className="home-active" href="/portal/applications?queue=active"><strong>{totals.active}</strong> {h.active} <span className="dash-arrow" aria-hidden="true">→</span></Link></header>
 <HomeEditorial locale={locale} items={editorial}/>
 {suggestions.length?<section className="home-decisions" aria-label={growthCopy.title}><div className="home-section-heading"><h2>{growthCopy.title}</h2><Link href="/portal/partners">{growthCopy.settings} →</Link></div><p className="text-sm text-slate-600">{growthCopy.note}</p>{suggestions.map(d=><Link key={d.id} className="home-action-row" href={"/portal/applications/new?destination="+encodeURIComponent(d.id)}><CountryFlag iso={d.iso}/><strong>{d.name}</strong><span className="home-action-cta">→</span></Link>)}</section>:null}
 <div className="agency-shortcuts">
   <Link className="ops-catalogue-entry" href="/portal/catalogue-updates">{operationalCopy[locale].allUpdates} <span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link>
   <Link className="ops-catalogue-entry" href="/portal/tools">{deskTitles[locale]} <span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link>
 </div>
 <div className="home-operational" data-wallet={canWallet}>
 <section className="home-actions" aria-labelledby="home-attention">
 {canCreate?<section className="dash-command home-destination" aria-label={ct("Create application")}><HomeDestinations programmes={programmes} requirements={programmeRequirements} scope={user.id+":"+user.agencyId} balance={canWallet?String(wallet.balance):""} canTopup={canTopup} options={destinations} shortcutIds={prioritizeFavorites(prefs.favorites,shortcutIds,destinations.map(d=>d.id))} locale={locale} labels={{title:searchLabel,choose:copy.choose,search:copy.destinationSearch,none:copy.none,noMatch:copy.noMatch,all:copy.all,shortcuts,opening}}/></section>:null}
 <div className="home-section-heading home-attention-heading"><h2 id="home-attention">{actionRequired>0?h.today:ui.follow}{actionRequired>0?<span className="home-count">{actionRequired}</span>:null}</h2>{actionRequired>0&&canUpload?<Link href="/portal/applications?documents=requested&sort=oldest&work=1">{h.process} →</Link>:null}</div>
 {actionRequired>0?<div className="home-action-list">{data.needsAttention.slice(0,3).map(r=><Link key={r.app.id} className="home-action-row" href={"/portal/applications/"+r.app.id+"?tab=documents"+(r.requestId?"#request-"+r.requestId:"")}><span className="home-action-dot"/><span><strong><bdi>{r.applicantSummary}</bdi></strong><small>{countryName({name:r.app.countryName,iso2:r.countryIso2},locale)} · {requestName(r.requestDocument)}</small></span><span className="home-action-cta">{canUpload?h.complete:h.view} →</span></Link>)}{actionRequired>3?<Link className="home-more" href="/portal/applications?documents=requested">{smartCopy.all} →</Link>:null}</div>:<p className="home-clear"><span aria-hidden="true">✓</span> {ui.allClear}</p>}
 {data.unreadMessages>0?<Link className="home-action-row" href="/portal/applications?focus=unread"><span className="home-message-dot"/><strong>{h.messages}</strong><span className="home-action-cta">{data.unreadMessages} →</span></Link>:null}
 {data.drafts[0]&&canCreate?<Link className="home-action-row" href={"/portal/applications/"+data.drafts[0].app.id}><span className="home-message-dot"/><span><strong>{h.resume}</strong><small><bdi>{data.drafts[0].applicantSummary}</bdi> · {h.draft}</small></span><span className="home-action-cta">→</span></Link>:null}
 <HomeResume scope={user.id+":"+user.agencyId} locale={locale} exclude={data.drafts[0]?.app.id} knownCases={data.recentApplications.map(r=>({id:r.app.id,name:r.applicantSummary}))}/>
 </section>
 {canWallet?<section className="home-wallet" aria-label={h.wallet}><div className="home-section-heading"><h2>{h.wallet}</h2><Link href="/portal/wallet">{h.view} →</Link></div><div className="dash-metric dash-wallet"><span>{{fr:"Solde disponible",en:"Available balance",ar:"الرصيد المتاح"}[locale]}</span><strong><bdi className="dash-wallet-number">{formattedBalance.replace(/ DZD$/,"")}{formattedBalance.endsWith(" DZD")?<span className="dash-currency">DZD</span>:null}</bdi></strong><div className="dash-wallet-actions">{canTopup?<Link href="/portal/wallet#topup" className="dash-topup">+ {topup}</Link>:null}</div>{lowWallet?<p className="dash-wallet-warning">{smartCopy.insufficient}</p>:null}{usualCapacity&&!lowWallet?<p className="home-wallet-estimate"><span>{ui.estimate}</span><strong><bdi>{usualCapacity.value.count} {ui.unit}</bdi> · {usualCapacity.destination.name}</strong></p>:null}{capacityRows.length>0?<details className="dash-capacity"><summary>{smartCopy.walletCapacity}</summary><div className="dash-capacity-panel"><p>{smartCopy.walletHint}</p>{capacityRows.map(({destination,value})=><div key={destination.id}><span>{destination.name} · <bdi>{formatAmount(value.minimum,"DZD",locale)}</bdi></span><strong>{value.count}</strong></div>)}</div></details>:null}</div></section>:null}
 </div>
 <div className="dash-workspace"><section className="dash-section dash-recent" aria-labelledby="dash-recent"><div className="dash-section-heading"><h2 id="dash-recent">{h.recent}</h2><div className="dash-recent-actions"><Link href="/portal/applications">{h.all} →</Link><details className="dash-more"><summary>{moreLabel} ⌄</summary><div className="dash-more-panel"><Link href="/portal/documents">{ct("Documents")}</Link><Link href="/portal/applicants">{ct("Applicants")}</Link></div></details></div></div>{recent.length?records(recent):<EmptyState title={ct("No applications yet")} body={ct("Submit your first visa application to see it tracked here.")} action={canCreate?<Link href="/portal/applications/new" className="btn-primary">{ct("Create application")}</Link>:undefined}/>}</section></div>
 {decisionRows.length?<section className="home-decisions"><div className="home-section-heading"><h2>{h.decisions}</h2><Link href="/portal/applications?focus=decision">{h.all} →</Link></div>{decisionRows.map(r=><Link className="home-action-row" key={r.app.id} href={"/portal/applications/"+r.app.id+"#official-decision"}><span><strong><bdi>{r.applicantSummary}</bdi></strong><small>{countryName({name:r.app.countryName,iso2:r.countryIso2},locale)}</small></span><StatusBadge code={r.statusCode} name={r.statusName}/><span className="home-action-cta">{h.view} →</span></Link>)}</section>:null}

 </div>;
}
