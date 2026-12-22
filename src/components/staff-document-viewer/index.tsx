"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {isDialogBackdrop,ownsClosedDialog} from "../../app/portal/applications/dialog-lifecycle";
import {workspaceDocumentAction} from "../../app/actions/documents";
import {staffPreviewUrl,type PreviewFailure} from "./preview-policy";
import {MediaViewer,type MediaReport} from "./media-viewer";
import {usePreview,hrefFor} from "./use-preview";
import {workspaceCopy,errors,type Locale} from "./copy";
import {needsAttention,scopedFiles,previousVersion,nextAttention,type StaffPreviewFile} from "./workspace-policy";
import "./viewer.css";
export type {StaffPreviewFile} from "./workspace-policy";

const PreviewContext=createContext<{open:(id:string)=>void;files:StaffPreviewFile[];locale:Locale}|null>(null);
export function StaffPreviewButton({id,children,text=false,className}:{id:string;children?:ReactNode;text?:boolean;className?:string}){
 const c=useContext(PreviewContext);if(!c||!c.files.some(f=>f.id===id&&staffPreviewUrl(hrefFor(f))))return null;
 return <button type="button" className={className??(text?"staff-doc-name":"btn-secondary btn-sm")} onClick={()=>c.open(id)}>{children??workspaceCopy[c.locale].preview}</button>;
}
export function StaffDocumentActions({id,previewLabel}:{id:string;previewLabel?:string}){
 const c=useContext(PreviewContext),file=c?.files.find(f=>f.id===id);if(!c||!file||!staffPreviewUrl(hrefFor(file)))return null;
 return <span className="staff-doc-actions"><StaffPreviewButton id={id}>{previewLabel}</StaffPreviewButton><a className="btn-secondary btn-sm" href={hrefFor(file)} download>{workspaceCopy[c.locale].download}</a></span>;
}
// An agency may open the verified bytes, never an arbitrary document URL.
// The staff renderer and review controls still require the local PDF engine.
function AgencyPdf({blob, name, locale}:{blob:Blob; name:string; locale:Locale}) {
 const link=useRef<HTMLAnchorElement>(null);
 useEffect(()=>{
   const anchor=link.current;
   if(!anchor)return;
   const url=URL.createObjectURL(blob);
   anchor.href=url;
   return ()=>{anchor.removeAttribute("href");URL.revokeObjectURL(url)};
 },[blob]);
 const [open,hint]={
   fr:["Ouvrir le PDF","Le document s’ouvre dans un nouvel onglet."],
   en:["Open PDF","The document opens in a new tab."],
   ar:["فتح ملف PDF","سيُفتح المستند في علامة تبويب جديدة."]
 }[locale];
 return <div className="staff-doc-message agency-pdf">
   <svg width="44" height="52" viewBox="0 0 44 52" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
     <path d="M6 2h21l13 13v32a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3ZM27 2v13h13M12 26h19M12 33h19M12 40h11"/>
   </svg>
   <strong><bdi>{name}</bdi></strong>
   <a className="btn-primary" ref={link} target="_blank" rel="noopener noreferrer">{open} <span aria-hidden="true">↗</span></a>
   <small>{hint}</small>
 </div>;
}
const ignoreReport=()=>{};
const issueNames=["blank","resolution","blur","exposure","contrast"] as const;
export function StaffDocumentViewer({files,locale,children,surface="staff"}:{files:StaffPreviewFile[];locale:Locale;children:ReactNode;surface?:"staff"|"agency"}){
 const t=workspaceCopy[locale],router=useRouter(),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLElement|null>(null),pending=useRef(false);
 const [id,setId]=useState<string|null>(null),[attempt,setAttempt]=useState(0),[compare,setCompare]=useState(false),[filter,setFilter]=useState(false);
 const [panel,setPanel]=useState<"list"|"view"|"detail">("view"),[report,setReport]=useState<{key:string;value:MediaReport}|null>(null),[renderError,setRenderError]=useState<{key:string;error:PreviewFailure}|null>(null);
 const [compareError,setCompareError]=useState<{key:string;error:PreviewFailure}|null>(null),[completed,setCompleted]=useState<ReadonlySet<string>>(new Set());
 const [working,setWorking]=useState(false),[reasonOpen,setReasonOpen]=useState(false),[reason,setReason]=useState(""),[feedback,setFeedback]=useState<"saved"|"error"|null>(null);
 const validFiles=files.filter(f=>staffPreviewUrl(hrefFor(f))),file=validFiles.find(f=>f.id===id),scope=file?scopedFiles(validFiles,file):[],list=filter?scope.filter(f=>needsAttention(f)&&!completed.has(f.id)):scope;
 const earlier=file?previousVersion(scope,file):undefined;
 const primary=usePreview(file,attempt),secondary=usePreview(compare?earlier:undefined,attempt);
 const onReport=useCallback((value:MediaReport)=>setReport({key:primary.key,value}),[primary.key]);
 const onError=useCallback((error:PreviewFailure)=>setRenderError({key:primary.key,error}),[primary.key]);
 const onCompareError=useCallback((error:PreviewFailure)=>setCompareError({key:secondary.key,error}),[secondary.key]);
 const result=report?.key===primary.key?report.value:undefined,err=primary.error??(renderError?.key===primary.key?renderError.error:undefined);
 const err2=secondary.error??(compareError?.key===secondary.key?compareError.error:undefined);
 function select(next:string){if(pending.current)return;setId(next);setAttempt(a=>a+1);setCompare(false);setReport(null);setRenderError(null);setCompareError(null);setReasonOpen(false);setReason("");setFeedback(null);setPanel("view")}
 function open(next:string){if(!validFiles.some(f=>f.id===next)||pending.current)return;const node=dialog.current;if(!node)return;if(!node.open){trigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setFilter(false);node.showModal()}select(next)}
 function close(){if(!pending.current)dialog.current?.close()}
 useEffect(()=>{if(id&&!file&&!pending.current)dialog.current?.close()},[id,file]);
 const review=surface==="staff"?file?.review:undefined,canAct=Boolean(review&&result?.ready&&!err&&!working&&!completed.has(file?.id??"")&&feedback!=="error");
 async function act(operation:"accept"|"replacement"){
  if(!file||!review||!canAct||pending.current||(operation==="accept"?!review.canAccept:!review.canReplace||reason.trim().length<5))return;
  pending.current=true;setWorking(true);setFeedback(null);
  const data=new FormData();for(const [k,v] of Object.entries({documentId:file.id,applicationId:review.applicationId,checklistItemId:review.checklistItemId,version:String(review.version),updatedAt:review.updatedAt,operation,reason:operation==="replacement"?reason.trim():""}))data.set(k,v);
  let ok=false;try{ok=(await workspaceDocumentAction(data)).ok}catch{}
  pending.current=false;setWorking(false);
  if(!ok){setFeedback("error");return}
  const done=new Set(completed);done.add(file.id);setCompleted(done);
  const next=operation==="accept"?nextAttention(scope,file,done):undefined;
  if(next)select(next.id);setReasonOpen(false);setReason("");setFeedback("saved");router.refresh();
 }
 const currentIndex=scope.findIndex(f=>f.id===id);
 function failure(error:PreviewFailure,onRetry:()=>void){return <div className="staff-doc-message" role="alert"><p>{errors[locale][error]}</p>{!["unsupported","denied","missing","large","protected","session"].includes(error)&&<button type="button" className="staff-doc-tool" onClick={onRetry}>{t.retry}</button>}</div>}
 return <PreviewContext.Provider value={{open,files:validFiles,locale}}>{children}
  <dialog ref={dialog} className="staff-doc-dialog" dir={locale==="ar"?"rtl":"ltr"} aria-label={t.preview}
   onKeyDown={e=>{if(working||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||!(e.target instanceof HTMLElement)||e.target.closest("input,textarea,select,button,a,[contenteditable]"))return;const step=e.key==="ArrowRight"?(locale==="ar"?-1:1):e.key==="ArrowLeft"?(locale==="ar"?1:-1):0;const next=scope[currentIndex+step];if(step&&next){e.preventDefault();select(next.id)}}}
   onCancel={e=>{if(pending.current)e.preventDefault()}} onClick={e=>{if(isDialogBackdrop(e.target,e.currentTarget,e.clientX,e.clientY))close()}}
   onClose={e=>{e.stopPropagation();if(!ownsClosedDialog(e.target,e.currentTarget))return;setId(null);setCompare(false);setReport(null);setRenderError(null);setCompareError(null);setReason("");setReasonOpen(false);setFeedback(null);setCompleted(new Set());if(trigger.current?.isConnected)trigger.current.focus({preventScroll:true});trigger.current=null}}>
   <header className="staff-doc-header"><div className="staff-doc-heading"><span className="staff-doc-caption">{file?.reference??t.preview}</span><h2><bdi>{file?.label??file?.name??t.preview}</bdi></h2>{file?.label&&<p><bdi>{file.name}</bdi></p>}</div>
   <div className="staff-doc-actions">{file&&<a className="btn-primary btn-sm" href={hrefFor(file)} download>{t.download}</a>}<button type="button" className="staff-doc-close" aria-label={t.close} disabled={working} onClick={close}>×</button></div></header>
   {file&&<>
    <div className="staff-doc-mobile-tabs" role="group" aria-label={t.documents}>{(["list","view","detail"] as const).map(p=><button key={p} type="button" aria-pressed={panel===p} onClick={()=>setPanel(p)}>{p==="list"?t.documents:p==="view"?t.preview:t.details}</button>)}</div>
    <div className="staff-doc-layout" data-panel={panel}>
     <aside className="staff-doc-rail"><div className="staff-doc-rail-title"><h3>{t.documents} <bdi>{scope.length}</bdi></h3>{surface==="staff"&&<div className="staff-doc-filters"><button type="button" aria-pressed={!filter} onClick={()=>setFilter(false)}>{t.all}</button><button type="button" aria-pressed={filter} onClick={()=>setFilter(true)}>{t.attention}</button></div>}</div>
      <div className="staff-doc-list">{!list.length&&<p>{t.empty}</p>}{list.map(f=><button type="button" key={f.id} disabled={working} aria-current={f.id===id?"true":undefined} onClick={()=>select(f.id)}><strong><bdi>{f.label??f.name}</bdi></strong><span><bdi>{f.subject??f.reference??f.name}</bdi>{f.version!==undefined&&<bdi> · V{f.version}</bdi>}</span>{f.statusLabel&&<small>{completed.has(f.id)?"✓ ":null}{f.statusLabel}</small>}</button>)}</div>
     </aside>
     <div className="staff-doc-center"><div className="staff-doc-nav"><div className="staff-doc-controls"><button className="staff-doc-tool" type="button" disabled={working||currentIndex<=0} onClick={()=>select(scope[currentIndex-1]!.id)} aria-label={t.previous}>{locale==="ar"?"→":"←"}</button><bdi>{currentIndex+1}/{scope.length}</bdi><button className="staff-doc-tool" type="button" disabled={working||currentIndex>=scope.length-1} onClick={()=>select(scope[currentIndex+1]!.id)} aria-label={t.next}>{locale==="ar"?"←":"→"}</button></div>{earlier&&<button type="button" className="staff-doc-tool" disabled={working} aria-pressed={compare} onClick={()=>{setCompare(v=>!v);setCompareError(null)}}>{compare?t.stopCompare:t.compare}</button>}</div>
      <div className={compare&&earlier?"staff-doc-comparison":"staff-doc-single"}>
       <div className="staff-doc-media-wrap">{compare&&<div className="staff-doc-version-label">{t.currentVersion} <bdi>V{file.version}</bdi></div>}{err?failure(err,()=>select(file.id)):surface==="agency"&&primary.blob?.type==="application/pdf"?<AgencyPdf key={primary.key} blob={primary.blob} name={file.name} locale={locale}/>:primary.blob?<MediaViewer key={primary.key} blob={primary.blob} file={file} locale={locale} onReport={onReport} onError={onError} comparison={compare}/>:<div className="staff-doc-message" role="status">{t.busy}</div>}</div>
       {compare&&earlier&&<div className="staff-doc-media-wrap"><div className="staff-doc-version-label">{t.previousVersion} <bdi>V{earlier.version}</bdi></div>{err2?failure(err2,()=>setAttempt(a=>a+1)):surface==="agency"&&secondary.blob?.type==="application/pdf"?<AgencyPdf key={secondary.key} blob={secondary.blob} name={earlier.name} locale={locale}/>:secondary.blob?<MediaViewer key={secondary.key} blob={secondary.blob} file={earlier} locale={locale} onReport={ignoreReport} onError={onCompareError} comparison/>:<div className="staff-doc-message" role="status">{t.busy}</div>}</div>}
      </div>
     </div>
     <aside className="staff-doc-detail"><section><h3>{t.context}</h3><dl>{([[t.reference,file.reference],[t.traveller,file.subject],[t.agency,file.agency],[t.version,file.version===undefined?null:"V"+file.version],[t.date,file.date],[t.size,file.sizeLabel??(file.sizeBytes===undefined?undefined:new Intl.NumberFormat(locale,{style:"unit",unit:"megabyte",maximumFractionDigits:2}).format(file.sizeBytes/1_000_000))],[t.status,file.statusLabel],[t.passportNumber,file.passport?.number],[t.expiry,file.passport?.expiry]] as const).filter(([,v])=>v!==null&&v!==undefined&&v!=="").map(([k,v])=><div key={k}><dt>{k}</dt><dd><bdi>{v}</bdi></dd></div>)}</dl></section>
      {surface==="staff"&&<><section className="staff-doc-check"><h3>{t.quality}</h3><p className="staff-doc-note">{t.qualityNote}</p>{file.duplicateCount!==undefined&&file.duplicateCount>1&&<p className="staff-doc-warning">{t.duplicate} ({file.duplicateCount})</p>}
       {result?.quality?<ul>{issueNames.filter(i=>result.quality!.issues.includes(i)).map(i=><li className="staff-doc-warning" key={i}>{t[i]}</li>)}{result.repeated&&<li className="staff-doc-warning">{t.repeated}</li>}{!result.quality.issues.length&&!result.repeated&&<li>{t.noWarnings}</li>}</ul>:<p>{t.analysisUnavailable}</p>}
      </section>
      {review&&<section className="staff-doc-review"><h3>{t.details}</h3>{feedback&&<p role={feedback==="error"?"alert":"status"} className={feedback==="error"?"staff-doc-warning":"staff-doc-success"}>{feedback==="error"?t.actionError:t.saved}</p>}
       {review.canAccept&&<button type="button" className="btn-primary btn-sm" disabled={!canAct} onClick={()=>void act("accept")}>{working?t.busy:t.accept}</button>}
       {review.canReplace&&<button type="button" className="staff-doc-tool" disabled={!canAct} onClick={()=>setReasonOpen(v=>!v)}>{t.replacement}</button>}
       {reasonOpen&&<form onSubmit={e=>{e.preventDefault();void act("replacement")}}><label>{t.reason}<textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={5} maxLength={1000} required disabled={working}/></label><button className="btn-primary btn-sm" type="submit" disabled={!canAct||reason.trim().length<5}>{t.confirmReplacement}</button></form>}
      </section>}</>}
     </aside>
    </div>
   </>}
  </dialog></PreviewContext.Provider>
}
