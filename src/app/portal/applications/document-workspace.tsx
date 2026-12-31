"use client";
import {uploadLimitLabel} from "@/lib/prepare-agency-upload";
import {useEffect,useRef,useState,type ReactNode,type KeyboardEvent} from "react";
import {DocumentPreviewButton} from "./document-viewer";
import {supportsDocumentPreview} from "./document-preview-blob";
import {agencyFileSize} from "./agency-file-size";
import {staffPreviewBlob} from "@/components/staff-document-viewer/preview-policy";
type Locale="fr"|"en"|"ar";
type FileInfo={id:string;name:string;mime:string;version:number;size:string;date:string};
export type DocumentWorkspaceEntry={key:string;group:"required"|"other"|"decision"|"action";title:string;filename:string;statusCode:string;status:string;priority?:boolean;file?:FileInfo;content?:ReactNode;requestKey?:string;aliases?:string[];required?:boolean;uploadable?:boolean};
type Props={terminal:boolean;locale:Locale;entries:DocumentWorkspaceEntry[];summary:string;complete:boolean;missing:number;requestCount:number;historyCount:number;policy:string;history:ReactNode};
const labels={
 fr:{documents:"Documents",required:"Pièces requises",other:"Autres documents",decision:"Décision officielle",action:"À traiter",history:"Historique",all:"Tous",search:"Rechercher une pièce…",none:"Aucun document dans cette vue.",select:"Document sélectionné",preview:"Aperçu",expand:"Agrandir l’aperçu",version:"Version",size:"Taille",date:"Ajouté le",noAction:"Aucune demande ouverte",missing:"manquantes",policy:"Conditions de téléversement",loading:"Chargement…",error:"Aperçu indisponible",retry:"Réessayer",unsupported:"Aperçu indisponible pour ce format. Téléchargez le fichier pour le consulter.",openRequest:"Traiter la demande",check:"Vérifiez le contenu et le destinataire avant transmission.",files:"pièces",historyEmpty:"Aucune demande clôturée.",back:"Revenir aux documents"},
 en:{documents:"Documents",required:"Required documents",other:"Other documents",decision:"Official decision",action:"To do",history:"History",all:"All",search:"Find a document…",none:"No documents in this view.",select:"Selected document",preview:"Preview",expand:"Expand preview",version:"Version",size:"Size",date:"Added on",noAction:"No open requests",missing:"missing",policy:"Upload requirements",loading:"Loading…",error:"Preview unavailable",retry:"Retry",unsupported:"This file cannot be previewed. Download it to view its contents.",openRequest:"Handle request",check:"Check the content and recipient before sharing.",files:"items",historyEmpty:"No closed requests.",back:"Back to documents"},
 ar:{documents:"الوثائق",required:"الوثائق المطلوبة",other:"وثائق أخرى",decision:"القرار الرسمي",action:"إجراءات مطلوبة",history:"السجل",all:"الكل",search:"ابحث عن وثيقة…",none:"لا توجد وثائق في هذا العرض.",select:"الوثيقة المحددة",preview:"معاينة",expand:"تكبير المعاينة",version:"الإصدار",size:"الحجم",date:"تاريخ الإضافة",noAction:"لا توجد طلبات مفتوحة",missing:"ناقصة",policy:"شروط رفع الوثائق",loading:"جارٍ التحميل…",error:"المعاينة غير متاحة",retry:"إعادة المحاولة",unsupported:"المعاينة غير متاحة لهذا النوع. نزّلوا الملف للاطلاع عليه.",openRequest:"معالجة الطلب",check:"تحقق من المحتوى والمستلم قبل المشاركة.",files:"وثائق",historyEmpty:"لا توجد طلبات مغلقة.",back:"العودة إلى الوثائق"}
};
const fileIcon=<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6"/></svg>;
export function VerifiedPreview({file,locale}:{file:Pick<FileInfo,"id"|"mime"|"name">;locale:Locale}){
 const t=labels[locale],[url,setUrl]=useState(""),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 const supported=supportsDocumentPreview(file.mime);
 useEffect(()=>{setUrl("");setError(false);if(!supported)return;const a=new AbortController();let objectUrl="";
 void (async()=>{try{const r=await fetch("/api/documents/"+encodeURIComponent(file.id),{cache:"no-store",credentials:"same-origin",redirect:"error",signal:a.signal,headers:{"X-Document-Intent":"preview"}});const b=await staffPreviewBlob(r,file.mime);if(a.signal.aborted)return;objectUrl=URL.createObjectURL(b);setUrl(objectUrl)}catch{if(!a.signal.aborted)setError(true)}})();
 return()=>{a.abort();if(objectUrl)URL.revokeObjectURL(objectUrl)}},[file.id,file.mime,supported,retry]);
 // Native PDF plug-ins refuse a sandboxed frame. Offer only the verified, ephemeral PDF blob in a separate tab.
 if(file.mime==="application/pdf")return error?<button type="button" className="btn-secondary" onClick={()=>setRetry(n=>n+1)}>{t.error} · {t.retry}</button>:
   url?<a className="btn-secondary case-open-pdf" href={url} target="_blank" rel="noopener noreferrer">
     {({fr:"Ouvrir le PDF",en:"Open PDF",ar:"فتح ملف PDF"})[locale]} <span aria-hidden="true">↗</span>
   </a>:<span role="status">{t.loading}</span>;
 return <div className="r09-inline-preview" aria-busy={supported&&!url&&!error}>{!supported?<p>{t.unsupported}</p>:error?<div role="alert"><p>{t.error}</p><button type="button" className="btn-secondary btn-sm" onClick={()=>setRetry(v=>v+1)}>{t.retry}</button></div>:!url?<p role="status">{t.loading}</p> :<img alt={file.name} src={url} onError={()=>setError(true)}/>}</div>
}
export function ArchivedPdf({id,name,locale}:{id:string;name:string;locale:Locale}){
 const [ready,setReady]=useState(false);
 return <div className="archived-pdf">
  {ready?<VerifiedPreview key={id} file={{id,name,mime:"application/pdf"}} locale={locale}/>:<button type="button" className="btn-secondary" onClick={()=>setReady(true)}>{({fr:"Préparer l’aperçu",en:"Prepare preview",ar:"تحضير المعاينة"})[locale]}</button>}
  <a className="btn-secondary" download href={"/api/documents/"+encodeURIComponent(id)}>{({fr:"Télécharger",en:"Download",ar:"تنزيل"})[locale]}</a>
 </div>;
}
export function DocumentWorkspace({terminal,locale,entries,summary,complete,missing,requestCount,historyCount,policy,history}:Props){
 const t=labels[locale],defaultEntry=entries.find(e=>e.group==="action")??entries.find(e=>e.priority)??entries.find(e=>e.group==="decision")??entries[0];
 const [selected,setSelected]=useState(defaultEntry?.key??""),[filter,setFilter]=useState<"all"|"action"|"required"|"other"|"decision">("all"),[query,setQuery]=useState(""),[preview,setPreview]=useState(Boolean(defaultEntry?.file&&!defaultEntry.priority)),[showHistory,setShowHistory]=useState(false);
 const list=useRef<HTMLDivElement>(null),inspector=useRef<HTMLElement>(null);
 const groups=["action","decision","required","other"] as const;
 const ordered=groups.flatMap(g=>entries.filter(e=>e.group===g).sort((a,b)=>Number(Boolean(b.priority))-Number(Boolean(a.priority))));
 const visible=ordered.filter(e=>(filter==="all"||(filter==="action"?e.group==="action"||e.priority:filter==="required"?e.required:e.group===filter))&&(!query.trim()||(e.title+" "+e.filename+" "+e.status).toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale))));
 const current=visible.find(e=>e.key===selected);
 const firstVisible=visible[0]?.key??"";
 useEffect(()=>{if(current||showHistory)return;if(selected!==firstVisible)setSelected(firstVisible);setPreview(false)},[current,firstVisible,selected,showHistory]);
 useEffect(()=>{if(entries.length<=8){setFilter("all");setQuery("")}},[entries.length]);
 function choose(key:string,show=true){const entry=entries.find(e=>e.key===key);if(!entry)return;setSelected(key);setPreview(Boolean(show&&entry.file&&!entry.priority));setShowHistory(false)}
 function changeFilter(next:typeof filter){setFilter(next);setQuery("");const first=ordered.find(e=>next==="all"||(next==="action"?e.group==="action"||e.priority:next==="required"?e.required:e.group===next));if(first)choose(first.key);else{setSelected("");setPreview(false);setShowHistory(false)}}
 function selectRow(key:string){choose(key);if(window.matchMedia("(max-width: 999px)").matches)inspector.current?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}
 useEffect(()=>{const hash=()=>{const key=window.location.hash.slice(1);const entry=entries.find(e=>e.key===key||e.aliases?.includes(key));if(entry){setSelected(entry.key);setFilter("all");setQuery("");setShowHistory(false);setPreview(Boolean(entry.file&&!entry.priority))}};hash();window.addEventListener("hashchange",hash);return()=>window.removeEventListener("hashchange",hash)},[entries]);
 function keydown(e:KeyboardEvent<HTMLButtonElement>,key:string){const i=visible.findIndex(x=>x.key===key);if(e.key==="ArrowDown"||e.key==="ArrowUp"||e.key==="Home"||e.key==="End"){e.preventDefault();const next=visible[e.key==="Home"?0:e.key==="End"?visible.length-1:Math.max(0,Math.min(visible.length-1,i+(e.key==="ArrowDown"?1:-1)))];if(next){choose(next.key);list.current?.querySelector<HTMLButtonElement>('[data-entry="'+next.key+'"]')?.focus()}}else if(e.key==="Escape"){setPreview(false)}else if(e.key==="Enter"&&current?.key===key&&current.file){e.preventDefault();setPreview(true)}}
 const extra={fr:{info:"Informations du fichier",download:"Télécharger",previous:"Document précédent",next:"Document suivant",return:"Aperçu",show:"Voir le document",hide:"Masquer l’aperçu",locked:"Documents verrouillés",decisionHint:"Contrôlez le destinataire avant transmission."},en:{info:"File information",download:"Download",previous:"Previous document",next:"Next document",return:"Preview",show:"View document",hide:"Hide preview",locked:"Documents locked",decisionHint:"Check the recipient before sharing."},ar:{info:"معلومات الملف",download:"تنزيل",previous:"الوثيقة السابقة",next:"الوثيقة التالية",return:"معاينة",show:"عرض الوثيقة",hide:"إخفاء المعاينة",locked:"الوثائق مقفلة",decisionHint:"تحقق من المستلم قبل المشاركة."}}[locale];
 const index=visible.findIndex(e=>e.key===current?.key);
 const pdf=current?.file?.mime==="application/pdf";
 const fileSize=(size:string)=>agencyFileSize(size,locale);
 const hasFilters=entries.length>8;
 const actionLabel=locale==="fr"?(requestCount===1?"1 action requise":requestCount+" actions requises"):locale==="en"?(requestCount===1?"1 action required":requestCount+" actions required"):requestCount+" إجراءات مطلوبة";
 const missingLabel=locale==="fr"?(missing===1?"1 pièce manquante":missing+" pièces manquantes"):locale==="en"?(missing===1?"1 missing document":missing+" missing documents"):missing+" وثائق ناقصة";
 return <section className="dossier-documents r09-workspace r091-workspace" aria-label={t.documents} onKeyDown={e=>{if(e.key==="Escape")setPreview(false)}}>
 <header className="r09-heading"><h2>{t.documents}</h2><div className="r09-summary"><span className={complete?"r08-complete":""}>{summary}</span>{missing>0?<span>{missingLabel}</span>:null}{requestCount>0?<span className="r08-warning">{actionLabel}</span>:null}</div></header>
 <div className="r09-split">
 <div className="r09-library" ref={list}>
 <div className="r09-tools"><div className="r09-filters">{!hasFilters?<span className="r091-library-label">{({fr:"Pièces du dossier",en:"Case documents",ar:"وثائق الطلب"}[locale])}</span>:null}{(["all","action","required","decision","other"] as const).filter(g=>hasFilters&&(g==="all"||entries.some(e=>g==="action"?e.group==="action"||e.priority:g==="required"?e.required:e.group===g))).map(g=><button type="button" key={g} aria-pressed={filter===g} onClick={()=>changeFilter(g)}>{t[g]}{g==="action"&&requestCount>0?" "+requestCount:""}</button>)}</div>{historyCount>0?<button type="button" className="r091-history-toggle" aria-pressed={showHistory} onClick={()=>{setShowHistory(v=>!v);if(!showHistory)setPreview(false);else if(current)choose(current.key)}}>{t.history+" ("+historyCount+")"}</button>:null}{entries.length>8?<input className="input r09-search" aria-label={t.search} placeholder={t.search} value={query} onChange={e=>{const value=e.target.value;setQuery(value);const first=ordered.find(x=>(filter==="all"||(filter==="action"?x.group==="action"||x.priority:filter==="required"?x.required:x.group===filter))&&(x.title+" "+x.filename+" "+x.status).toLocaleLowerCase(locale).includes(value.trim().toLocaleLowerCase(locale)));if(!first){setSelected("");setPreview(false);setShowHistory(false)}else if(!visible.some(x=>x.key===current?.key&&(x.title+" "+x.filename+" "+x.status).toLocaleLowerCase(locale).includes(value.trim().toLocaleLowerCase(locale))))choose(first.key)}}/>:null}</div>
 <div className="r09-list">{groups.map(g=>{const rows=visible.filter(e=>e.group===g);return rows.length?<section key={g} className="r09-group"><h3>{t[g]}</h3>{rows.map(entry=><div key={entry.key} className="r09-document-row" data-selected={!showHistory&&entry.key===current?.key}><button type="button" data-entry={entry.key} aria-pressed={!showHistory&&entry.key===current?.key} onClick={()=>selectRow(entry.key)} onKeyDown={e=>keydown(e,entry.key)} className="r09-row-select"><span className="r09-icon">{fileIcon}</span><span className="r09-row-name"><strong>{entry.title}</strong>{(entry.group==="action"||entry.group==="other")?<small><bdi>{entry.filename}</bdi></small>:null}</span><span className="dossier-doc-state" data-doc-state={entry.statusCode}>{entry.status}</span></button></div>)}</section>:null})}{!visible.length?<p className="r09-empty">{t.none}</p>:null}</div>
 </div>
 <aside className="r09-inspector" ref={inspector} aria-label={t.select}>
 {showHistory?<div className="r09-inspector-body"><div className="r091-toolbar"><h3>{t.history} ({historyCount})</h3><button type="button" className="r091-tool" onClick={()=>{setShowHistory(false);if(current)choose(current.key)}}>{t.back}</button></div>{historyCount?history:<p>{t.historyEmpty}</p>}</div>:current?<div className="r09-inspector-body fluid-document-panel" key={current.key}>
 <div className="r091-toolbar"><h3>{current.title}</h3>{current.file?<div className="r091-tools">
 {!pdf&&supportsDocumentPreview(current.file.mime)&&<DocumentPreviewButton id={current.file.id} variant="button" locale={locale}>{t.expand}</DocumentPreviewButton>}
 <a className="r091-tool" download aria-label={extra.download+" · "+current.file.name} title={extra.download} href={"/api/documents/"+encodeURIComponent(current.file.id)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg></a></div>:null}</div>
 {current.priority||current.uploadable?<><span className="dossier-doc-state fluid-request-state" data-doc-state={current.statusCode}>{current.status}</span>{current.requestKey?<button className="btn-primary btn-sm" type="button" onClick={()=>choose(current.requestKey!)}>{t.openRequest}</button>:null}{current.content}</>:null}
 {current.file?<>{pdf?<div className="case-pdf-open">
   <span aria-hidden="true">PDF</span>
   <div><strong><bdi>{current.file.name}</bdi></strong><small><bdi>{fileSize(current.file.size)}</bdi> · {t.version} <bdi>{current.file.version}</bdi></small></div>
   <VerifiedPreview key={current.file.id} file={current.file} locale={locale}/>
 </div>:preview?<VerifiedPreview key={current.file.id} file={current.file} locale={locale}/>:<button type="button" className="btn-secondary btn-sm r091-show" onClick={()=>setPreview(true)}>{extra.show}</button>}
 <div className="r091-preview-footer"><div className="r091-navigation"><button type="button" className="r091-tool" aria-label={extra.previous} title={extra.previous} disabled={index<=0} onClick={()=>{const entry=visible[index-1];if(entry)choose(entry.key)}}>‹</button><span aria-live="polite"><bdi>{index>=0?index+1:"–"} / {visible.length}</bdi></span><button type="button" className="r091-tool" aria-label={extra.next} title={extra.next} disabled={index<0||index>=visible.length-1} onClick={()=>{const entry=visible[index+1];if(entry)choose(entry.key)}}>›</button></div>{current.group==="decision"?<span className="r09-hint">{extra.decisionHint}</span>:null}</div>
 <details className="r091-file-details"><summary>{extra.info}</summary><p className="r091-filename"><bdi>{current.file.name}</bdi></p><dl className="r09-meta"><div><dt>{t.version}</dt><dd><bdi>v{current.file.version}</bdi></dd></div><div><dt>{t.size}</dt><dd><bdi>{fileSize(current.file.size)}</bdi></dd></div><div><dt>{t.date}</dt><dd><bdi>{current.file.date}</bdi></dd></div></dl>{!current.priority&&!current.uploadable?current.content:null}</details></>:!current.priority&&!current.uploadable?current.content:null}
 </div>:<p className="r09-empty">{t.none}</p>}
 {!terminal&&!current?.uploadable?<details className="r09-policy"><summary>{t.policy}</summary><p>{policy}</p><p>{uploadLimitLabel(locale)}</p></details>:null}
 </aside></div>
 </section>
}
