import Link from "next/link";
import {randomUUID} from "node:crypto";
import {adminPageUser} from "@/lib/page-auth";
import {getUiLocale} from "@/lib/ui-i18n";
import {growthWritesAllowed,requireGrowthAccess} from "@/lib/agency-growth-access";
import {marketingIntelligence} from "@/lib/marketing-intelligence-data";
import {studioPlans} from "@/lib/marketing-studio-data";
import {SEGMENTS,audienceFor,chooseVariant,type Segment} from "@/lib/marketing-studio";
import {algerDay} from "@/lib/marketing-intelligence";
import {studioCopy} from "@/lib/marketing-studio-copy";
import {PageHeader,EmptyState,Flash} from "@/components/ui";
import {flashFrom} from "@/lib/action-helpers";
import {cancelStudioAction} from "@/app/actions/marketing-studio";
import {Composer} from "./composer";
export const dynamic="force-dynamic";
type Params=Record<string,string|string[]|undefined>;
export default async function StudioPage({searchParams}:{searchParams:Promise<Params>}){
 const params=await searchParams,u=await adminPageUser(),locale=await getUiLocale(params),c=studioCopy[locale],now=new Date();
 try{requireGrowthAccess(u)}catch{return <EmptyState title={c.none}/>}
 const [r,plans]=await Promise.all([marketingIntelligence(u,locale,now),studioPlans(u)]);
 const source=plans.find(p=>p.id===(params.edit??params.duplicate));
 const editing=!!source&&params.edit===source.id;
 const product=r.products.find(p=>p.id===(source?.plan.productId??params.product))??r.products[0];
 const segment:Segment=source?.plan.segment??(typeof params.segment==="string"&&(SEGMENTS as readonly string[]).includes(params.segment)?params.segment as Segment:"all");
 const dates=new Map(r.suggestions.map(s=>[s.agency.id,s.next]));
 const audience=product?audienceFor(r.accounts,r.usage,product,segment,now,dates):[];
 const review=audience.filter(a=>a.reason==="review");
 const writable=u.role==="SUPER_ADMIN"&&growthWritesAllowed();
 const labels={fr:{edit:"Modifier",duplicate:"Dupliquer",new:"Nouveau brouillon",unavailable:"Prestation inactive : choisissez une nouvelle campagne."},en:{edit:"Edit",duplicate:"Duplicate",new:"New draft",unavailable:"Inactive service: choose a new campaign."},ar:{edit:"تعديل",duplicate:"نسخ",new:"مسودة جديدة",unavailable:"خدمة غير نشطة: اختر حملة جديدة."}}[locale];
 return <div className="space-y-6 min-w-0" dir={locale==="ar"?"rtl":"ltr"}><nav aria-label="Growth OS" className="workspace-tabs flex flex-wrap gap-5 border-b border-line pb-3 text-sm"><Link className="font-medium" href="/admin/agency-growth/2027">Growth OS 2027</Link><Link className="underline" href="/admin/agency-growth/intelligence">{c.back}</Link><Link className="underline" href="/admin/agency-growth/intelligence?view=performance">{c.metrics}</Link><Link className="underline" href="/admin/agency-growth/marketing">{c.prefs}</Link></nav>
 <PageHeader title={c.title} subtitle={c.subtitle}/>{source&&<Link className="text-sm underline" href="/admin/agency-growth/studio">{labels.new}</Link>}<Flash {...flashFrom(params)}/><p className="text-sm text-slate-600">{c.notice}</p>
 <form method="get" className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><input type="hidden" name="lang" value={locale}/><label className="min-w-0 flex-1 text-sm">{c.product}<select name="product" defaultValue={product?.id??""} className="input mt-1 w-full">{r.products.map(p=><option key={p.id} value={p.id}>{p.country} · {p.name}</option>)}</select></label><label className="min-w-0 flex-1 text-sm">{c.segment}<select name="segment" defaultValue={segment} className="input mt-1 w-full">{SEGMENTS.map(s=><option value={s} key={s}>{c[s]}</option>)}</select></label><button className="btn-primary">{c.choose}</button></form>
 <div className="grid grid-cols-2 gap-3 border-y border-line py-4 md:grid-cols-5">{(["review","permission","duplicate","destination","frequency"] as const).map(k=><div key={k}><p className="text-xs text-slate-600">{c[k]}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{audience.filter(a=>a.reason===k).length}</p></div>)}</div>
 {product&&<><details className="border-b border-line pb-4"><summary className="cursor-pointer text-sm font-semibold">{c.review} · {review.length}</summary><div className="mt-3 max-h-64 overflow-auto"><table className="w-full"><tbody>{review.map(a=><tr key={a.agency.id} className="border-b border-line"><td className="py-2 text-sm">{a.agency.name}</td><td className="py-2 text-sm">{c[a.kind]}</td></tr>)}</tbody></table></div></details>{source&&source.plan.productId!==product.id?<p role="alert">{labels.unavailable}</p>:<Composer key={locale+":"+product.id+":"+segment+":"+(source?.revision??"new")} locale={locale} product={product} segment={segment} today={algerDay(now)} writable={writable} requestId={randomUUID()} initialPlan={source?.plan} edit={editing&&source?{id:source.id,revision:source.revision}:undefined}/>}</>}
 <section className="border-t border-line pt-5"><h2 className="text-lg font-semibold">{c.queue}</h2><p className="mt-1 text-sm text-slate-600">{c.source}</p>{!plans.length?<p className="mt-4 text-sm">{c.none}</p>:<div className="mt-4 divide-y divide-slate-200">{plans.map(p=>{const prod=r.products.find(x=>x.id===p.plan.productId);const rows=prod?audienceFor(r.accounts,r.usage,prod,p.plan.segment,now,dates).filter(a=>a.reason==="review"):[];const countA=rows.filter(a=>chooseVariant(p.id,a.agency.id,!!p.plan.subjectB)==="A").length;return <div className="flex flex-wrap items-start justify-between gap-3 py-4" key={p.id}><div className="min-w-0 flex-1"><p className="break-words font-semibold">{p.plan.name}</p><p className="mt-1 text-sm text-slate-600">{c[p.plan.mode]} · {p.plan.reviewDate} · {prod?prod.country+" · "+prod.name:"—"}</p><p className="mt-1 break-words text-sm">{p.plan.subjectA}{p.plan.subjectB?" / "+p.plan.subjectB:""}</p><p className="mt-1 text-xs text-slate-600">{c.variant}: A {countA} / B {rows.length-countA}</p></div>{writable&&<div className="flex flex-wrap gap-3 text-sm"><Link className="underline" href={"?edit="+p.id+"&lang="+(p.plan.locale??locale)}>{labels.edit}</Link><Link className="underline" href={"?duplicate="+p.id+"&lang="+(p.plan.locale??locale)}>{labels.duplicate}</Link><form action={cancelStudioAction}><input type="hidden" name="id" value={p.id}/><input type="hidden" name="expectedRevision" value={p.revision}/><button className="text-sm underline" type="submit">{c.cancel}</button></form></div>}</div>})}</div>}</section></div>;
}
