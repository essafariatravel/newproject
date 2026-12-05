import Link from "next/link";
import {adminPageUser} from "@/lib/page-auth";
import {getUiLocale} from "@/lib/ui-i18n";
import {growthWritesAllowed,requireGrowthAccess} from "@/lib/agency-growth-access";
import {marketingOverview} from "@/lib/marketing-preferences-data";
import {marketingCopy} from "@/lib/marketing-preferences-copy";
import {intelligenceCopy} from "@/lib/marketing-intelligence-copy";
import {importSuppressionAction,importHistoryAction} from "@/app/actions/marketing-preferences";
import {PageHeader,EmptyState,Flash} from "@/components/ui";
import {flashFrom} from "@/lib/action-helpers";
export const dynamic="force-dynamic";
export default async function MarketingAdmin({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const user=await adminPageUser(),locale=await getUiLocale(),c=marketingCopy[locale];
 try{requireGrowthAccess(user)}catch{return <EmptyState title="Not authorized"/>}
 const r=await marketingOverview(user),writable=user.role==="SUPER_ADMIN"&&growthWritesAllowed();
 const fmt=(d:Date)=>new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Algiers"}).format(d);
 return <div className="max-w-5xl"><Link href="/admin/agency-growth" className="mb-4 inline-block text-sm underline">B2B Growth</Link><Link href="/admin/agency-growth/intelligence" className="ms-5 mb-4 inline-block text-sm underline">{intelligenceCopy[locale].title} →</Link><PageHeader title={c.admin} subtitle={c.adminIntro}/><Flash {...flashFrom(await searchParams)}/>
 <div className="grid grid-cols-2 gap-5 border-b border-line pb-5 md:grid-cols-4">{(["consented","unknown","declined","suppressed"] as const).map(k=><div key={k}><p className="text-sm text-slate-600">{c[k]}</p><p className="mt-2 text-3xl font-semibold tabular-nums">{r.counts[k]}</p></div>)}</div>
 <div className="flex flex-wrap gap-5 border-b border-line py-4 text-sm">{(["daily","weekly","monthly"] as const).map(k=><span key={k}>{c[k]} : <strong>{r.counts[k]}</strong></span>)}<span>{c.duplicates} : <strong>{r.counts.duplicate}</strong></span></div>
 <section className="py-5"><h2 className="text-lg font-semibold">{c.suppression} · {r.suppressionCount}</h2><p className="mt-2 text-sm text-slate-600">{c.sync}</p>{r.sync.map(s=><p key={s.source} className="mt-2 text-sm">{s.source} · {s.at?fmt(s.at):c.never}</p>)}
 {writable&&<details className="mt-4 border-y border-line py-3"><summary className="cursor-pointer font-medium">{c.importList}</summary><form action={importSuppressionAction} className="mt-4 max-w-2xl space-y-3"><label className="block text-sm">{c.source}<select name="source" required className="input mt-1 w-full"><option value="MAILSUITE">Mailsuite</option><option value="GMAIL">Gmail</option></select></label><label className="block text-sm">{c.addresses}<textarea name="addresses" rows={5} maxLength={250000} className="input mt-1 w-full"/></label><label className="flex gap-2 text-sm"><input type="checkbox" name="empty"/>{c.empty}</label><label className="flex gap-2 text-sm"><input type="checkbox" name="confirmed" required/>{c.confirmList}</label><button type="submit" className="btn-primary">{c.import}</button></form></details>}
 </section><section className="border-t border-line py-5"><h2 className="text-lg font-semibold">{c.history}</h2><p className="mt-1 text-sm text-slate-600">{c.historyHint}</p>{r.history.length? <ul className="mt-4 divide-y divide-slate-200">{r.history.map(h=><li key={h.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{h.campaign}</span><span className="text-slate-600">{h.source} · {h.sentAt}</span></li>)}</ul>:<p className="mt-4 text-sm">{c.noneHistory}</p>}
 {writable&&<details className="mt-4 border-y border-line py-3"><summary className="cursor-pointer font-medium">{c.historyImport}</summary><form action={importHistoryAction} className="mt-4 max-w-2xl space-y-3"><label className="block text-sm">{c.historyFormat}<textarea name="history" required rows={6} maxLength={500000} className="input mt-1 w-full"/></label><label className="flex gap-2 text-sm"><input name="confirmed" type="checkbox" required/>{c.historyConfirm}</label><button className="btn-primary" type="submit">{c.import}</button></form></details>}</section></div>;
}
