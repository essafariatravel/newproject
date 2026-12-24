"use client";
import Link from "next/link";
import {useId,useRef,useEffect,useState} from "react";
import {RequestDrafts,useRequestDrafts} from "./applications/new/request-drafts";
import {DocumentViewerProvider,DocumentPreviewButton} from "./applications/document-viewer";
import {HomeResume} from "./home-case-tools";
type Locale="fr"|"en"|"ar";
export type FollowCase={id:string;name:string;reference:string;country:string;status:string;code:string;href:string};
type Verified={id:string;name:string;mime:string};
const copy={
 fr:{title:"Mon suivi",due:"À compléter",messages:"Messages non lus",draft:"Brouillon",recent:"Décisions récentes",open:"Tous les dossiers",close:"Fermer",resume:"Reprendre",none:"Aucune intervention requise",more:"Tout voir",download:"Télécharger",verify:"Vérification du document…",again:"Réessayer",wait:"Document officiel en attente",failed:"Vérification indisponible"},
 en:{title:"My applications",due:"Action needed",messages:"Unread messages",draft:"Draft",recent:"Recent decisions",open:"All applications",close:"Close",resume:"Resume",none:"No action required",more:"View all",download:"Download",verify:"Checking document…",again:"Retry",wait:"Official document pending",failed:"Unable to check document"},
 ar:{title:"متابعة الطلبات",due:"بحاجة إلى استكمال",messages:"رسائل غير مقروءة",draft:"مسودة",recent:"أحدث القرارات",open:"جميع الطلبات",close:"إغلاق",resume:"متابعة",none:"لا إجراء مطلوب",more:"عرض الكل",download:"تنزيل",verify:"جارٍ التحقق من الوثيقة…",again:"إعادة المحاولة",wait:"في انتظار الوثيقة الرسمية",failed:"تعذر التحقق من الوثيقة"}
};
function Official({id,locale}:{id:string;locale:Locale}){
 const t=copy[locale];
 const [files,setFiles]=useState<Verified[]|null>(null),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const ac=new AbortController();
  fetch("/api/agency/cases/"+encodeURIComponent(id)+"/decision",{method:"POST",cache:"no-store",signal:ac.signal})
    .then(async response=>{
      if(!response.ok)throw Error();
      const result=await response.json() as {files:Verified[]};
      if(!ac.signal.aborted)setFiles(result.files);
    }).catch(()=>{if(!ac.signal.aborted)setError(true)});
  return ()=>ac.abort();
 },[id,attempt]);
 return <div className="pt-files">{error?<p role="alert">{t.failed} <button type="button" onClick={()=>{setError(false);setAttempt(v=>v+1)}}>{t.again}</button></p>:
  !files?.length?<span role="status">{files?t.wait:t.verify}</span>:
  <DocumentViewerProvider locale={locale} files={files}>{files.map(f=><div key={f.id}>
   <DocumentPreviewButton id={f.id} locale={locale}><bdi>{f.name}</bdi></DocumentPreviewButton>
   <a download href={"/api/documents/"+encodeURIComponent(f.id)}>{t.download}<span className="sr-only"> {f.name}</span></a>
  </div>)}</DocumentViewerProvider>}</div>
}
type Props={scope:string;locale:Locale;due:FollowCase[];decisions:FollowCase[];stored:FollowCase[];unread:number;known:{id:string;name:string}[];total:number;canCreate:boolean;canRead:boolean};
export function TrackingPanel({scope,locale,due,decisions,stored,unread,known,total,canCreate,canRead}:Props){
 const uid=useId(),ref=useRef<HTMLDialogElement>(null),[open,setOpen]=useState(false);
 const drafts=useRequestDrafts(scope),t=copy[locale];
 const show=()=>{ref.current?.showModal();setOpen(true)};
 function row(r:FollowCase){
  return <div className="pt-row" key={r.id}>
    <Link href={r.href} prefetch={false} onClick={()=>ref.current?.close()}>
      <span aria-hidden="true" data-code={r.code} className="pt-icon">
       <svg viewBox="0 0 24 24"><path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5"/><path d={r.code==="APPROVED"?"m9 14 2 2 4-5":r.code==="REJECTED"||r.code==="REFUSED"?"m10 12 4 4m0-4-4 4":"M9 12h6m-6 4h4"}/></svg>
      </span>
      <span><strong><bdi>{r.name}</bdi></strong><small><bdi>{r.reference}</bdi> · {r.country} · {r.status}</small></span>
      <span aria-hidden="true" className="directional">→</span>
    </Link>
    {canRead&&open&&decisions.includes(r)&&["APPROVED","REJECTED"].includes(r.code)&&<Official id={r.id} locale={locale}/>}
  </div>
 }
 return <>
  {canCreate&&drafts.length>0&&<button className="pt-trigger" type="button" onClick={show}>{t.resume} · {drafts.length}</button>}
  <button type="button" className="pt-trigger p36-end" aria-haspopup="dialog" onClick={show}><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 6M12 7v5l4 2"/></svg>{t.title} <span aria-hidden="true">→</span></button>
  <dialog className="pt-sheet" ref={ref} aria-labelledby={uid} onClose={()=>setOpen(false)} onClick={e=>{if(e.target===e.currentTarget)ref.current?.close()}}>
   <div className="pt-inner">
    <header><h2 id={uid}>{t.title}</h2><button type="button" onClick={()=>ref.current?.close()} aria-label={t.close}>×</button></header>
    {unread>0&&<Link className="pt-more" href="/portal/applications?focus=unread">{t.messages} · {unread}<span className="directional">→</span></Link>}
    {due.length>0&&<section><h3>{t.due} · {total}</h3>{due.map(row)}{total>due.length&&<Link href="/portal/applications?documents=requested&work=1">{t.more}</Link>}</section>}
    {!total&&!unread&&<p className="pt-clear">{t.none}</p>}
    <HomeResume scope={scope} locale={locale} knownCases={known} exclude={stored[0]?.id}/>
    {canCreate&&<RequestDrafts scope={scope} locale={locale}/>}
    {canCreate&&stored.length>0&&<section><h3>{t.draft}</h3>{stored.map(row)}</section>}
    {decisions.length>0&&<section><h3>{t.recent}</h3>{decisions.map(row)}<Link className="pt-more" href="/portal/applications?focus=decision">{t.more}<span className="directional">→</span></Link></section>}
    <footer><Link className="pt-all" href="/portal/applications">{t.open}<span aria-hidden="true" className="directional">→</span></Link></footer>
   </div>
  </dialog>
 </>
}
