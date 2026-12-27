import "./marketing.css";
import { countryName } from "@/lib/country-names";
import {AcademyHelp} from "@/components/academy-help";
import Link from "next/link";
import {onboardingCopy} from "@/lib/marketing-onboarding-copy";
import {portalPageUser} from "@/lib/page-auth";
import {getUiLocale} from "@/lib/ui-i18n";
import {marketingPreferenceFor} from "@/lib/marketing-preferences-data";
import {marketingCopy} from "@/lib/marketing-preferences-copy";
import {FREQUENCIES} from "@/lib/marketing-preferences";
import {saveMarketingAction} from "@/app/actions/marketing-preferences";
import {PageHeader,Flash} from "@/components/ui";
import {flashFrom} from "@/lib/action-helpers";
export const dynamic="force-dynamic";
export default async function MarketingPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const user=await portalPageUser(),locale=await getUiLocale(),c=marketingCopy[locale],p=await marketingPreferenceFor(user);
 const editable=p.canEdit&&p.status!=="suppressed";
 const params=await searchParams,onboarding=onboardingCopy[locale],fromDashboard=params.from==="onboarding";
 const selected=p.status==="unknown"&&p.pending?p.pending:p.frequency;
 const labels = {
   fr:{readOnly:"Ces préférences sont en lecture seule. Les notifications de dossiers et de sécurité restent actives.",all:"Toutes les destinations",state:"Accord de l’agence"},
   en:{readOnly:"These settings are read-only. Case and security notifications remain active.",all:"All destinations",state:"Agency consent"},
   ar:{readOnly:"هذه التفضيلات للقراءة فقط. تظل إشعارات الملفات والأمان فعالة.",all:"جميع الوجهات",state:"موافقة الوكالة"},
 }[locale];
 const countries = p.options.filter(x=>x.iso).map(x=>({
   iso:x.iso!, name:countryName({name:x.name,iso2:x.iso,nameAr:x.ar,nameFr:x.fr},locale),
 })).sort((a,b)=>a.name.localeCompare(b.name,locale));
 const destinations = p.destinations.map(iso=>countries.find(country=>country.iso===iso)?.name??iso);
 return <div className="profile-marketing" dir={locale==="ar"?"rtl":"ltr"}><Link href={fromDashboard?"/portal":"/portal/profile?tab=preferences"} className="marketing-back"><span aria-hidden="true">{locale==="ar"?"→":"←"}</span>{fromDashboard?onboarding.back:c.back}</Link><PageHeader title={c.title} subtitle={editable?c.intro:labels.readOnly} actions={<AcademyHelp locale={locale} module="marketing"/>}/><Flash {...flashFrom(params)}/>
  <dl className="marketing-overview">
   <div><dt>{c.email}</dt><dd><bdi>{p.email}</bdi></dd></div>
   <div><dt>{labels.state}</dt><dd>{c[p.status]}{p.updatedAt&&<time dateTime={p.updatedAt.toISOString()}> · {new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeZone:"Africa/Algiers"}).format(p.updatedAt)}</time>}</dd></div>
   {!editable&&<div><dt>{c.frequency}</dt><dd>{c[p.frequency]}</dd></div>}
   {!editable&&p.status==="consented"&&<div><dt>{c.destinations}</dt><dd>{destinations.length?new Intl.ListFormat(locale).format(destinations):labels.all}</dd></div>}
  </dl>
  {p.status==="suppressed"?<p className="mt-5 text-sm">{c.blocked}</p>:null}
  {p.status==="unknown"&&p.pending&&<p className="mt-5 border-b border-line pb-4 text-sm leading-relaxed">{onboarding.pending} <strong>{c[p.pending]}</strong> {editable&&onboarding.confirm}</p>}
  {editable&&<form action={saveMarketingAction} className="mt-6 space-y-6">
   <fieldset disabled={!editable} className="space-y-3"><legend className="mb-3 font-semibold">{c.frequency}</legend>{FREQUENCIES.map(f=><label key={f} className="flex items-center gap-3 py-1 text-sm"><input type="radio" required name="frequency" value={f} defaultChecked={selected===f}/>{c[f]}</label>)}</fieldset>
   <fieldset disabled={!editable}><legend className="mb-1 font-semibold">{c.destinations}</legend><p className="mb-3 text-xs text-slate-600">{c.all}</p><div className="grid max-h-64 grid-cols-1 gap-2 overflow-auto border-y border-line py-3 sm:grid-cols-2">{countries.map(x=><label key={x.iso} className="flex items-center gap-2 text-sm"><input type="checkbox" name="destinations" value={x.iso!} defaultChecked={p.destinations.includes(x.iso!)}/>{x.name}</label>)}</div></fieldset>
   <label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" className="mt-1" name="consent" disabled={!editable}/>{c.consent}</label>
   {editable&&<button className="btn-primary" type="submit">{c.save}</button>}
  </form>}</div>;
}
