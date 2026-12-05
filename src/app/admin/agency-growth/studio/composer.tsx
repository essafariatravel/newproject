"use client";
import {useState} from "react";
import {previewHtml,type Product} from "@/lib/marketing-intelligence";
import {studioCopy} from "@/lib/marketing-studio-copy";
import {saveStudioAction} from "@/app/actions/marketing-studio";
import {type Segment} from "@/lib/marketing-studio";
type Locale="fr"|"en"|"ar";
const templates={
 fr:{discovery:["Votre première demande.","Découvrez les prestations visa disponibles dans votre espace professionnel. Consultez les conditions avant de soumettre votre premier dossier."],crossSell:["De nouvelles destinations.","Diversifiez vos prestations avec les services visa déjà disponibles dans votre espace agence."],reactivation:["Redécouvrez nos prestations.","Consultez les services disponibles et leurs conditions actualisées pour vos prochaines demandes."],loyalty:["Développons votre activité.","Explorez les prestations disponibles pour accompagner les prochaines demandes de vos voyageurs."]},
 en:{discovery:["Your first request.","Explore available visa services and current requirements before submitting your first case."],crossSell:["New destinations.","Diversify your services with the visa options available in your agency workspace."],reactivation:["Rediscover our services.","Review available services and current requirements for your next request."],loyalty:["Grow your business.","Explore available services for your travellers’ next requests."]},
 ar:{discovery:["طلبكم الأول.","اكتشفوا خدمات التأشيرة المتاحة والشروط قبل تقديم أول ملف."],crossSell:["وجهات جديدة.","نوعوا خدماتكم مع خيارات التأشيرة المتاحة في فضاء وكالتكم."],reactivation:["اكتشفوا خدماتنا من جديد.","راجعوا الخدمات المتاحة والشروط الحالية لطلباتكم القادمة."],loyalty:["طوروا نشاطكم.","اكتشفوا الخدمات المتاحة لطلبات مسافريكم القادمة."]}
};
export function Composer({locale,product,segment,today,writable}:{locale:Locale;product:Product;segment:Segment;today:string;writable:boolean}){
 const c=studioCopy[locale],initial=segment==="all"?"crossSell":segment,template=templates[locale][initial];
 const [title,setTitle]=useState(template[0]??""),[body,setBody]=useState(template[1]??""),[a,setA]=useState("ESSAFARIA VISA OS | "+product.country),[b,setB]=useState(""),[pre,setPre]=useState(""),[variant,setVariant]=useState<"A"|"B">("A");
 return <div className="grid gap-6 xl:grid-cols-2">
  <form action={saveStudioAction} className="space-y-4">
   <input type="hidden" name="productId" value={product.id}/><input type="hidden" name="segment" value={segment}/>
   <div><p className="mb-2 text-sm font-semibold">{c.library}</p><div className="flex flex-wrap gap-2">{(["discovery","crossSell","reactivation","loyalty"] as const).map(k=><button type="button" key={k} onClick={()=>{setTitle(templates[locale][k][0]??"");setBody(templates[locale][k][1]??"")}} className="rounded border border-line px-3 py-2 text-sm">{c[k]}</button>)}</div></div>
   <label className="block text-sm">{c.name}<input required name="name" maxLength={100} defaultValue={product.country+" · "+c[initial]} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.subjectA}<input required name="subjectA" maxLength={160} value={a} onChange={e=>setA(e.target.value)} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.subjectB}<input name="subjectB" maxLength={160} value={b} onChange={e=>setB(e.target.value)} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.preheader}<input name="preheader" maxLength={180} value={pre} onChange={e=>setPre(e.target.value)} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.headline}<input required name="title" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.body}<textarea required name="body" rows={5} maxLength={1800} value={body} onChange={e=>setBody(e.target.value)} className="input mt-1 w-full"/></label>
   <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">{c.date}<input type="date" name="reviewDate" min={today} defaultValue={today} required className="input mt-1 w-full"/></label><label className="block text-sm">{c.state}<select name="mode" className="input mt-1 w-full"><option value="draft">{c.draft}</option><option value="queued">{c.queued}</option></select></label></div>
   {writable?<button type="submit" className="btn-primary">{c.save}</button>:<p className="text-sm text-slate-600">{c.onlyOwner}</p>}
  </form>
  <div className="min-w-0 space-y-3"><div className="flex gap-3"><button type="button" onClick={()=>setVariant("A")} aria-pressed={variant==="A"} className="rounded border border-line px-3 py-1 text-sm">A</button><button type="button" disabled={!b} onClick={()=>setVariant("B")} aria-pressed={variant==="B"} className="rounded border border-line px-3 py-1 text-sm">B</button></div><p className="break-words text-sm font-medium">{variant==="B"&&b?b:a}</p><p className="break-words text-xs text-slate-600">{pre}</p><iframe title={c.preview} sandbox="" referrerPolicy="no-referrer" className="h-[750px] w-full border border-line" srcDoc={previewHtml({title,body,cta:c.cta,notice:c.footer,locale,product})}/><p className="text-xs text-slate-600">{c.previewWarning}</p></div>
 </div>;
}
