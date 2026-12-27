import { portalFeatureOpen } from "@/lib/portal-feature-access";
import { redirect } from "next/navigation";
import {portalPageUser} from "@/lib/page-auth";
import {academyAchievement} from "@/lib/academy-lms";
import {getUiLocale} from "@/lib/ui-i18n";
import {notFound} from "next/navigation";
import Link from "next/link";
import {PrintAchievement} from "./print";
export const dynamic="force-dynamic";
export default async function Achievement({params}:{params:Promise<{reference:string}>}){
 const u=await portalPageUser();if(!await portalFeatureOpen("academy"))redirect("/portal/academy");const locale=await getUiLocale(),{reference}=await params;
 const r=await academyAchievement(u,reference).catch(()=>null);if(!r)notFound();
 const c={fr:{title:"Attestation interne de réussite",name:"Participant",agency:"Agence",score:"Résultat",date:"Date de réussite",ref:"Référence interne",version:"Version de l’évaluation",note:"Évaluation ESSAFARIA à livre ouvert. Cette attestation ne constitue ni un diplôme ni une accréditation réglementaire. La référence est consultable uniquement depuis le compte titulaire.",back:"Retour à l’Academy",print:"Imprimer"},en:{title:"Internal achievement record",name:"Participant",agency:"Agency",score:"Result",date:"Passed on",ref:"Internal reference",version:"Assessment version",note:"ESSAFARIA open-book assessment. This record is neither a diploma nor regulatory accreditation. The reference is accessible only from the owner's account.",back:"Back to Academy",print:"Print"},ar:{title:"إثبات النجاح الداخلي",name:"المشارك",agency:"الوكالة",score:"النتيجة",date:"تاريخ النجاح",ref:"المرجع الداخلي",version:"إصدار التقييم",note:"تقييم داخلي مفتوح المراجع لدى ESSAFARIA. ليس شهادة دراسية أو اعتمادا تنظيميا. المرجع متاح فقط من حساب صاحبه.",back:"العودة إلى الأكاديمية",print:"طباعة"}}[locale];
 const date=new Intl.DateTimeFormat(locale,{dateStyle:"long",timeZone:"Africa/Algiers"}).format(new Date(r.date));
 return <div className="academy-record" dir={locale==="ar"?"rtl":"ltr"} lang={locale}>
  <div className="flex flex-wrap justify-between gap-3 mb-4 academy-print-controls">
   <Link className="btn-secondary" href="/portal/academy">{c.back}</Link>
   <PrintAchievement label={c.print}/>
  </div>
  <article id="academy-achievement" aria-labelledby="achievement-title">
   <header className="record-brand">
    <img src="/images/essafaria-logo.png" alt="" width="80" height="58"/>
    <div dir="ltr" lang="en"><strong>ESSAFARIA TRAVEL · VISA OS</strong><p>Academy · Visa Operations</p></div>
   </header>
   <h1 id="achievement-title">{c.title}</h1>
   <dl className="record-holder">
    <div><dt>{c.name}</dt><dd><bdi>{u.name}</bdi></dd></div>
    <div><dt>{c.agency}</dt><dd><bdi>{u.agencyName??"—"}</bdi></dd></div>
   </dl>
   <dl className="record-result">
    <div><dt>{c.score}</dt><dd><bdi dir="ltr">{r.score}/8</bdi></dd></div>
    <div><dt>{c.date}</dt><dd><time dateTime={r.date}>{date}</time></dd></div>
    <div><dt>{c.version}</dt><dd><bdi dir="ltr">{String(r.bankVersion)}</bdi></dd></div>
   </dl>
   <footer>
    <dl><div><dt>{c.ref}</dt><dd><bdi dir="ltr">{r.reference}</bdi></dd></div></dl>
    <p>{c.note}</p>
   </footer>
  </article>
  <style>{recordCss}</style>
 </div>
}

// This stylesheet is rendered only for an authorised record, alongside its print controls.
const recordCss=`
.academy-record{max-inline-size:50rem;margin-inline:auto;min-inline-size:0}
#academy-achievement{
 --record-ink:var(--one-ink,#0b1c30);--record-rule:var(--one-rule,#e2e5e9);
 box-sizing:border-box;color:var(--record-ink);background:white;border:1px solid var(--record-rule);
 padding:clamp(20px,5vw,54px);line-height:1.45;overflow-wrap:anywhere;
 font-variant-numeric:tabular-nums
}
#academy-achievement :is(h1,p,dl,dt,dd){margin:0;overflow-wrap:anywhere}
#academy-achievement .record-brand{
 display:flex;align-items:center;gap:18px;border-block-end:2px solid var(--record-ink);
 padding-block-end:18px;font-size:.875rem;line-height:1.5
}
#academy-achievement .record-brand img{object-fit:contain;width:76px;height:55px;flex:none}
#academy-achievement .record-brand strong{letter-spacing:.055em;font-weight:650}
#academy-achievement :is(.record-brand p,dt,footer p){color:#536175}
#academy-achievement h1{font-size:clamp(1.75rem,4vw,2.45rem);line-height:1.2;font-weight:600;margin-block:40px}
.academy-record:not([dir=rtl]) #academy-achievement h1{letter-spacing:-.025em}
#academy-achievement :is(.record-holder,.record-result){display:grid;gap:22px}
#academy-achievement dt{font-size:.9rem;line-height:1.4}
#academy-achievement dd{margin-block-start:5px;font-size:1.125rem;font-weight:550}
#academy-achievement .record-holder>div:first-child dd{font-size:1.625rem;line-height:1.3;font-weight:600}
#academy-achievement .record-result{grid-template-columns:minmax(0,1fr) minmax(0,1.45fr) minmax(0,1fr);
 margin-block:32px 44px;padding-block:24px;border-block:1px solid var(--record-rule)}
#academy-achievement .record-result>div:first-child dd{font-size:1.625rem;line-height:1.12}
#academy-achievement footer dd{font-family:ui-monospace,monospace;font-size:.9rem;line-height:1.5}
#academy-achievement footer p{font-size:.875rem;line-height:1.55;margin-block-start:20px}
@media screen and (max-width:600px){
 #academy-achievement .record-brand{gap:12px;font-size:.8125rem}
 #academy-achievement .record-brand img{width:60px;height:44px}
 #academy-achievement .record-result{grid-template-columns:minmax(0,1fr);gap:16px;margin-block:26px}
 #academy-achievement h1{margin-block:28px}
}
@page academyAchievement{size:A4 portrait;margin:18mm 19mm}
@media print{
 /* Remove the shell from print flow. Merely making it invisible can leave blank pages. */
 html:has(#academy-achievement),body:has(#academy-achievement),body :has(#academy-achievement){
  page:academyAchievement;
  display:block!important;position:static!important;box-sizing:border-box!important;
  width:auto!important;max-width:none!important;height:auto!important;min-height:0!important;max-height:none!important;
  padding:0!important;margin:0!important;border:0!important;overflow:visible!important;
  background:white!important;box-shadow:none!important;transform:none!important
 }
 body:has(#academy-achievement)>:not(:has(#academy-achievement)),
 body :has(#academy-achievement)>:not(#academy-achievement):not(:has(#academy-achievement)),
 .academy-print-controls{display:none!important}
 #academy-achievement{
  page:academyAchievement;width:100%;padding:0;border:0;position:static;
  --record-rule:#a5afb9;--record-ink:#0b1c30;
 }
 #academy-achievement :is(.record-brand,h1,dl>div,footer){break-inside:avoid}
 #academy-achievement :is(.record-brand,h1){break-after:avoid}
 #academy-achievement .record-brand{font-size:10pt;gap:5mm;padding-block-end:6mm;border-block-end:1.5pt solid var(--record-ink)}
 #academy-achievement .record-brand img{width:24mm;height:17mm}
 #academy-achievement h1{margin-block:18mm 16mm;font-size:26pt}
 #academy-achievement .record-holder{gap:8mm}
 #academy-achievement dt{font-size:10pt}
 #academy-achievement dd{margin-block-start:2mm;font-size:13pt}
 #academy-achievement .record-holder>div:first-child dd{font-size:20pt}
 #academy-achievement .record-result{gap:5mm;margin-block:14mm 20mm;padding-block:9mm;break-inside:avoid}
 #academy-achievement .record-result>div:first-child dd{font-size:18pt}
 #academy-achievement footer dd{font-size:10.5pt}
 #academy-achievement footer p{font-size:10pt;margin-block-start:7mm}
}
`;
