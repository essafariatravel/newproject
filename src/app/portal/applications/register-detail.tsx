"use client";
import {useRef,useState} from "react";
import Link from "next/link";
import {MAX_UPLOAD_BYTES,ALLOWED_MIME_TYPES} from "@/lib/types";
import {fileNameProblem} from "@/lib/filename";
import {SafeDocumentPreview} from "./new/safe-document-preview";
import {destinationPhoto} from "../agency-destination";
import {caseTabLink} from "./case-workspace";
import {CaseQuickView} from "./case-quick-view";
import {caseTone,Mark} from "./register-controls";
import type {Locale,RecordRow,RequestRow} from "./register-data";
import {requestText,registerCopy} from "./register-copy";

export type Attachment={file?:File;state:"added"|"invalid"|"interrupted"|"sending"|"closed"};
type Props={
  row:RecordRow;context:string;locale:Locale;canUpload:boolean;
  attachments:Record<string,Attachment>;change:(id:string,value?:Attachment)=>void;
  submit:(item:RequestRow,file:File)=>void;refreshing:boolean;received:boolean;next:()=>void;
};
export function RegisterDetail({row,locale,context,received,refreshing,next,canUpload,attachments,change,submit}:Props){
  const t=registerCopy(locale),image=destinationPhoto(row.iso,true),tone=caseTone(row);
  const [chosen,setChosen]=useState("");
  const item=row.needs.find(r=>r.id===chosen)??row.needs[0];
  // Only describe a recorded state. In particular an approval is not proof
  // that the official document is already available to download.
  const instruction = row.action==="cancellation" ? t.cancelReview
    : row.responsibility==="verification" ? t.receivedByTeam
    : row.responsibility==="checking" ? t.reviewing
    : row.responsibility==="processing" ? t.processing
    : tone==="embassy" ? t.embassy : null;
  return <div className="reg-person" data-tone={tone} data-attached={!!item&&!!attachments[item.id]?.file}>
    {image&&<div className="reg-landscape" aria-hidden="true" style={{backgroundImage:"url("+image+")"}}/>}
    <h2 id="reg-name" tabIndex={-1}><bdi>{row.traveller}</bdi></h2>
    <p className="reg-destination">{row.country} · <bdi>{row.visa}</bdi></p>
    <div className="reg-task">
      {received?<div role="status">
        <strong className="reg-success"><Mark name="check"/>{t.received}</strong>
        <p>{t.review}</p>
        <button type="button" className="reg-button reg-primary" disabled={refreshing} onClick={next}>{refreshing?t.loading:t.next}<Mark name="next"/></button>
      </div>:item?<div>
        {row.needs.length>1?<select aria-label={t.docs} value={item.id} onChange={e=>setChosen(e.target.value)}>
          {row.needs.map(n=><option key={n.id} value={n.id}>{requestText(n,locale)}</option>)}
        </select>:<strong className="reg-required"><Mark name="required"/>{requestText(item,locale)}</strong>}
        <p dir="auto">{item.reason}</p>
        {item.available&&canUpload?<Replacement key={item.id} item={item} locale={locale} attachment={attachments[item.id]} change={v=>change(item.id,v)} submit={file=>submit(item,file)}/>:
          <Link className="reg-button reg-primary" href={row.actionHref}>{t.docs}</Link>}
      </div>:<>
        <strong className="reg-indicator"><Mark name={tone}/>{row.action==="cancellation"?t.pendingCancel:row.status}</strong>
        {instruction&&<p className="reg-instruction">{instruction}</p>}
        {row.official?<CaseQuickView id={row.id} reference={row.reference} decisionTrigger locale={locale} decisionLabel={t.checkDecision}/>:null}
        <dl>{[[t.activity,row.updated],[t.docs,row.progress==="0/0"?null:row.progress],[t.estimate,row.estimate],[t.elapsed,row.elapsed],[t.fee,row.fee]].map(([label,value])=>value?<div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>:null)}</dl>
      </>}
    </div>
    {!received&&<>
      <Link className="reg-link" href={row.action==="cancellation"||row.action==="cancelled"?row.actionHref:row.href} prefetch={false}>
        {row.action==="cancellation"?t.cancel:t.open}<Mark name="open"/>
      </Link>
      <nav aria-label={t.stats}>{(["documents","messages","activity"] as const).map((tab,i)=><Link key={tab} prefetch={false} href={caseTabLink(row.id,context,tab)}><Mark name={tab==="documents"?"file":tab==="messages"?"message":"history"}/>{[t.docs,t.messages,t.history][i]}</Link>)}</nav>
    </>}
  </div>;
}
function Replacement({item,locale,attachment,change,submit}:{item:RequestRow;locale:Locale;attachment?:Attachment;change:(v?:Attachment)=>void;submit:(file:File)=>void}){
  const input=useRef<HTMLInputElement>(null),box=useRef<HTMLDivElement>(null);
  const [drag,setDrag]=useState(false),[preview,setPreview]=useState(false);
  const t=registerCopy(locale),file=attachment?.file,state=attachment?.state,busy=state==="sending",label=requestText(item,locale,true);
  function select(list:FileList|null){
    if(busy||!list?.length)return;
    const f=list[0]!;
    if(list.length!==1||!f.size||f.size>MAX_UPLOAD_BYTES||!ALLOWED_MIME_TYPES.includes(f.type)||fileNameProblem(f.name)||!/^.+\.(pdf|jpe?g|png|webp|docx?)$/i.test(f.name)){
      // A rejected replacement must never leave the earlier file submittable.
      setPreview(false);
      change({state:"invalid"});
    }else{change({file:f,state:"added"});setPreview(false)}
    box.current?.focus({preventScroll:true});
  }
  return <div className="reg-attachment" ref={box} role="group" tabIndex={0} aria-label={label} data-drag={drag}
    onDragOver={e=>{e.preventDefault();setDrag(!busy)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDrag(false)}}
    onDrop={e=>{e.preventDefault();setDrag(false);select(e.dataTransfer.files)}}
    onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();select(e.clipboardData.files)}}}>
    <input hidden type="file" ref={input} aria-label={label} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" disabled={busy} onChange={e=>{select(e.currentTarget.files);e.currentTarget.value=""}}/>
    {state==="invalid"&&<p role="alert">{t.invalid}</p>}
    {!file?<>
      <button type="button" className="reg-button reg-primary" onClick={()=>input.current?.click()}><Mark name="upload"/>{label}</button>
      <small>{t.hint}<br/>PDF, JPEG, PNG, WEBP, DOC, DOCX · {t.size}</small>
    </>:<>
      <div className="reg-filename"><Mark name="file"/><span><bdi>{file.name}</bdi>
        <small>{new Intl.NumberFormat(locale,{style:"unit",unit:"kilobyte"}).format(Math.ceil(file.size/1024))}{state==="added"&&<span role="status"> · {t.added}</span>}</small>
      </span>
      <button className="reg-icon" type="button" disabled={busy} aria-label={t.remove} onClick={()=>{change();setPreview(false);box.current?.focus()}}><Mark name="close"/></button></div>
      <div className="reg-filetools"><button type="button" disabled={busy} onClick={()=>input.current?.click()}>{t.replace}</button>
        {(/^(image\/|application\/pdf)/.test(file.type))&&<button type="button" aria-expanded={preview} onClick={()=>setPreview(!preview)}>{preview?t.close:t.preview}</button>}
      </div>
      {preview&&<SafeDocumentPreview file={file} locale={locale}/>}
      {state==="interrupted"&&<p role="alert"><strong>{t.failed}.</strong> {t.ackHint}</p>}
      {state==="closed"?<p role="alert">{t.closed}</p>:<button type="button" className="reg-button reg-primary" aria-live="polite" disabled={busy||state==="invalid"} onClick={()=>submit(file)}>
        {busy?t.sending:state==="interrupted"?t.retry:t.upload}{!busy&&<Mark name="next"/>}
      </button>}
    </>}
  </div>;
}
