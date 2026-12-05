import Link from "next/link";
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
 return <div className="max-w-3xl"><Link href="/portal/profile?tab=preferences" className="mb-4 inline-block text-sm underline">{c.back}</Link><PageHeader title={c.title} subtitle={c.intro}/><Flash {...flashFrom(await searchParams)}/>
  <section className="border-y border-line py-5"><p className="text-xs text-slate-600">{c.email}</p><p className="mt-1 font-medium"><bdi>{p.email}</bdi></p><p className="mt-2 text-sm text-slate-600">{c[p.status]}</p>{p.updatedAt&&<time className="text-xs text-slate-500" dateTime={p.updatedAt.toISOString()}>{new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeZone:"Africa/Algiers"}).format(p.updatedAt)}</time>}</section>
  {p.status==="suppressed"?<p className="mt-5 text-sm">{c.blocked}</p>:null}
  {!p.canEdit?<p className="mt-5 text-sm text-slate-600">{c.readOnly}</p>:null}
  <form action={saveMarketingAction} className="mt-6 space-y-6">
   <fieldset disabled={!editable} className="space-y-3"><legend className="mb-3 font-semibold">{c.frequency}</legend>{FREQUENCIES.map(f=><label key={f} className="flex items-center gap-3 py-1 text-sm"><input type="radio" required name="frequency" value={f} defaultChecked={p.frequency===f}/>{c[f]}</label>)}</fieldset>
   <fieldset disabled={!editable}><legend className="mb-1 font-semibold">{c.destinations}</legend><p className="mb-3 text-xs text-slate-600">{c.all}</p><div className="grid max-h-64 grid-cols-1 gap-2 overflow-auto border-y border-line py-3 sm:grid-cols-2">{p.options.filter(x=>x.iso).map(x=><label key={x.iso} className="flex items-center gap-2 text-sm"><input type="checkbox" name="destinations" value={x.iso!} defaultChecked={p.destinations.includes(x.iso!)}/>{locale==="fr"?x.fr||x.name:locale==="ar"?x.ar||x.name:x.name}</label>)}</div></fieldset>
   <label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" className="mt-1" name="consent" disabled={!editable}/>{c.consent}</label>
   {editable&&<button className="btn-primary" type="submit">{c.save}</button>}
  </form></div>;
}
