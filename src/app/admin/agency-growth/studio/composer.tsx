"use client";
import {useState,useEffect,useRef} from "react";
import {SubmitButton} from "@/components/forms";
import {StudioPreview} from "./studio-preview";
import styles from "./studio.module.css";
import type {Product} from "@/lib/marketing-intelligence";
import {creativeV51,type Draft} from "@/lib/growth-excellence";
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
 const [cta,setCta]=useState<Draft["cta"]>("portal"),[device,setDevice]=useState<"desktop"|"mobile">("desktop"),[selected,setSelected]=useState(initial);
 const [dirty,setDirty]=useState(false);const formRef=useRef<HTMLFormElement>(null);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};window.addEventListener("beforeunload",warn);return ()=>window.removeEventListener("beforeunload",warn)},[dirty]);
 const creative=creativeV51({locale,title,body,subject:variant==="B"&&b?b:a,preheader:pre,product,cta});
 const valid=!!creative&&!!a.trim()&&(!b.trim()||a.trim()!==b.trim());
 const ui={fr:{compose:"Composition",preview:"Aperçu en direct",desktop:"Ordinateur",mobile:"Mobile",advanced:"Objet B & préheader",delivery:"Relecture et statut",pending:"Enregistrement…",invalid:"Vérifiez les champs requis et les deux objets avant d’enregistrer.",dirty:"Modifications non enregistrées",reset:"Changer le modèle remplace le texte actuel. Continuer ?"},en:{compose:"Composition",preview:"Live preview",desktop:"Desktop",mobile:"Mobile",advanced:"Subject B & preheader",delivery:"Review and status",pending:"Saving…",invalid:"Check required fields and distinct subjects before saving.",dirty:"Unsaved changes",reset:"Changing the template replaces the current copy. Continue?"},ar:{compose:"تحرير المحتوى",preview:"معاينة مباشرة",desktop:"حاسوب",mobile:"هاتف",advanced:"الموضوع ب والنص التمهيدي",delivery:"المراجعة والحالة",pending:"جار الحفظ…",invalid:"تحقق من الحقول المطلوبة واختلاف الموضوعين قبل الحفظ.",dirty:"تغييرات غير محفوظة",reset:"تغيير القالب يستبدل النص الحالي. هل تريد المتابعة؟"}}[locale];
 const labels={fr:{channel:"Format du brouillon",cta:"Destination du CTA",download:"Exporter le brouillon HTML",note:"Export pour relecture uniquement. Pas de destinataires, d’envoi, de suivi ni de lien de désabonnement opérationnel.",portal:"Espace agence",register:"Inscription",academy:"Academy"},en:{channel:"Draft format",cta:"CTA destination",download:"Export HTML draft",note:"Review only. No recipients, delivery, tracking or working unsubscribe link.",portal:"Agency workspace",register:"Registration",academy:"Academy"},ar:{channel:"صيغة المسودة",cta:"وجهة الرابط",download:"تصدير مسودة HTML",note:"للمراجعة فقط. لا مستلمين أو إرسال أو تتبع أو رابط إلغاء اشتراك فعلي.",portal:"فضاء الوكالة",register:"التسجيل",academy:"الأكاديمية"}}[locale];
 function download(){if(!creative)return;const url=URL.createObjectURL(new Blob([creative.html],{type:"text/html;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download="essafaria-v51-draft.html";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <div className={styles.editor} dir={locale==="ar"?"rtl":"ltr"}>
  <form ref={formRef} action={saveStudioAction} onChange={()=>setDirty(true)} onSubmit={()=>setDirty(false)} className={styles.compose}>
   <div className={styles.heading}><h2>{ui.compose}</h2>{dirty&&<span role="status" className="text-xs text-slate-600">{ui.dirty}</span>}</div>
   <input type="hidden" name="productId" value={product.id}/><input type="hidden" name="segment" value={segment}/><input type="hidden" name="cta" value={cta}/><input type="hidden" name="locale" value={locale}/>
   <div><p className="mb-2 text-sm font-semibold">{c.library}</p><div className="flex flex-wrap gap-2">{(["discovery","crossSell","reactivation","loyalty"] as const).map(k=><button type="button" key={k} aria-pressed={selected===k} onClick={()=>{if(dirty&&!window.confirm(ui.reset))return;setTitle(templates[locale][k][0]??"");setBody(templates[locale][k][1]??"");setSelected(k);setDirty(true)}} className={styles.option}>{c[k]}</button>)}</div></div>
   <label className="block text-sm">{c.name}<input required name="name" maxLength={100} defaultValue={product.country+" · "+c[initial]} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.subjectA}<input required name="subjectA" maxLength={160} value={a} onChange={e=>setA(e.target.value)} className="input mt-1 w-full"/></label>
   <details className={styles.disclosure}><summary>{ui.advanced}</summary><label className="mt-3 block text-sm">{c.subjectB}<input name="subjectB" maxLength={160} value={b} onChange={e=>setB(e.target.value)} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.preheader}<input name="preheader" maxLength={180} value={pre} onChange={e=>setPre(e.target.value)} className="input mt-1 w-full"/></label></details>
   <label className="block text-sm">{c.headline}<input required name="title" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{c.body}<textarea required name="body" rows={5} maxLength={1800} value={body} onChange={e=>setBody(e.target.value)} className="input mt-1 w-full"/></label>
   <label className="block text-sm">{labels.cta}<select className="input mt-1 w-full" value={cta} onChange={e=>setCta(e.target.value as Draft["cta"])}>{(["portal","register","academy"] as const).map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
   <div className={styles.review}><h3 className="mb-3 text-base font-semibold">{ui.delivery}</h3><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">{c.date}<input type="date" name="reviewDate" min={today} defaultValue={today} required className="input mt-1 w-full"/></label><label className="block text-sm">{c.state}<select name="mode" className="input mt-1 w-full"><option value="draft">{c.draft}</option><option value="queued">{c.queued}</option></select></label></div>
   </div><div className={styles.actions}>{writable?<SubmitButton pendingLabel={ui.pending} disabled={!valid}>{c.save}</SubmitButton>:<p className="text-sm text-slate-600">{c.onlyOwner}</p>}{!valid&&<p role="status" className="text-sm text-slate-600">{ui.invalid}</p>}</div>
  </form>
  <div className={styles.preview}><div className={styles.heading}><h2>{ui.preview}</h2><span className="text-xs text-slate-600">V5.1</span></div>
    <div className={styles.toolbar}><div className={styles.options}>{(["A","B"] as const).map(k=><button key={k} type="button" disabled={k==="B"&&!b.trim()} aria-pressed={variant===k} onClick={()=>setVariant(k)} className={styles.option}>{k}</button>)}</div><div className={styles.options}>{(["desktop","mobile"] as const).map(k=><button key={k} type="button" aria-pressed={device===k} onClick={()=>setDevice(k)} className={styles.option}>{ui[k]}</button>)}</div></div>
    <div className="min-w-0 break-words border-b border-line py-3"><p className="text-sm font-medium">{variant==="B"&&b?b:a}</p>{pre&&<p className="mt-1 text-xs text-slate-600">{pre}</p>}</div>
    <StudioPreview locale={locale} creative={creative} device={device} onDownload={download}/>
  </div>
 </div>;
}
