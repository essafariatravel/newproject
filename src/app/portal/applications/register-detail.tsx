"use client";
import {useRef,useState} from "react";
import Link from "next/link";
import {MAX_UPLOAD_BYTES,ALLOWED_MIME_TYPES} from "@/lib/types";
import {fileNameProblem} from "@/lib/filename";
import {SafeDocumentPreview} from "./new/safe-document-preview";
import {RegisterInspector,JourneyRail,useJourney} from "./register-inspector";
import {CaseQuickView} from "./case-quick-view";
import {caseTone,Mark} from "./register-controls";
import type {Locale,RecordRow,RequestRow} from "./register-data";
import {requestText,registerCopy} from "./register-copy";

export type Attachment={file?:File;state:"added"|"invalid"|"interrupted"|"sending"|"closed"};
type Props={
  row:RecordRow;context:string;locale:Locale;canUpload:boolean;
  attachments:Record<string,Attachment>;change:(id:string,value?:Attachment)=>void;
  submit:(pairs:{item:RequestRow;file:File}[])=>void;
  more:boolean;automatic:boolean;setAutomatic:(value:boolean)=>void;sent:number;refreshing:boolean;received:boolean;next:()=>void;
};
export function RegisterDetail(props:Props){
  const {row,locale,context,received,refreshing,next,attachments,sent}=props;
  const t=registerCopy(locale),activity=useJourney(row,received),tone=caseTone(row);
  const item=row.needs.find(r=>attachments[r.id]?.file)??row.needs[0];
  // Only describe a recorded state. In particular an approval is not proof
  // that the official document is already available to download.
  const instruction = row.action==="cancellation" ? t.cancelReview
    : row.responsibility==="verification" ? t.receivedByTeam
    : row.responsibility==="checking" ? t.reviewing
    : row.responsibility==="processing" ? t.processing
    : tone==="embassy" ? t.embassy : null;
  return <div className="reg-person" data-tone={tone} data-attached={!!item&&!!attachments[item.id]?.file}>
    <h2 id="reg-name" tabIndex={-1}><bdi>{row.traveller}</bdi></h2>
    <p className="reg-destination">{row.country} · <bdi>{row.visa}</bdi></p>
    <div className="reg-task">
      {received?<div role="status">
        <strong className="reg-success"><Mark name="check"/>{sent>1?t.sentBatch+" · "+sent:t.received}</strong>
        {sent<=1&&<p>{t.review}</p>}
        <button type="button" className="reg-button reg-primary" disabled={refreshing} onClick={next}>{refreshing?t.loading:t.next}<Mark name="next"/></button>
      </div>:item?<Requests {...props}/>:<>
        <strong className="reg-indicator"><Mark name={tone}/>{row.action==="cancellation"?t.pendingCancel:activity?.ready?t.readyVisa:row.status}</strong>
        {instruction&&<p className="reg-instruction">{instruction}</p>}
        {row.official?<CaseQuickView id={row.id} reference={row.reference} decisionTrigger locale={locale} decisionLabel={t.checkDecision}/>:null}
        <JourneyRail activity={activity} locale={locale} row={row}/>
        <dl>{[[t.activity,row.updated],[t.docs,row.progress==="0/0"?null:row.progress],[t.estimate,row.estimate],[t.elapsed,row.elapsed],[t.fee,row.fee]].map(([label,value])=>value?<div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>:null)}</dl>
      </>}
    </div>
    {!received&&<>
      <RegisterInspector activity={activity} key={row.id+row.updated+row.needs.length} row={row} context={context} locale={locale}/>
      <Link className="reg-link" href={row.action==="cancellation"||row.action==="cancelled"?row.actionHref:row.href} prefetch={false}>
        {row.action==="cancellation"?t.cancel:t.open}<Mark name="open"/>
      </Link>
    </>}
  </div>;
}
function checked(file:File):Attachment{
  if(!file.size||file.size>MAX_UPLOAD_BYTES||!ALLOWED_MIME_TYPES.includes(file.type)||fileNameProblem(file.name)||!/^.+\.(pdf|jpe?g|png|webp|docx?)$/i.test(file.name)){
    return {state:"invalid"};
  }
  return {file,state:"added"};
}
function Requests({row,locale,canUpload,attachments,change,submit,automatic,setAutomatic,more,refreshing}:Props){
  const t=registerCopy(locale);
  const input=useRef<HTMLInputElement>(null),[problem,setProblem]=useState(false);
  const needed=row.needs.filter(r=>r.available&&canUpload);
  const busy=needed.some(n=>attachments[n.id]?.state==="sending");
  const empty=needed.filter(n=>!attachments[n.id]?.file);
  const pending=needed.flatMap(item=>{
    const a=attachments[item.id];
    return a?.file&&(a.state==="added"||a.state==="interrupted")?[{item,file:a.file}]:[];
  });
  function bulk(list:FileList|null){
    if(!list?.length||busy)return;
    if(list.length>empty.length){setProblem(true);return}
    setProblem(false);
    Array.from(list).forEach((file,index)=>change(empty[index]!.id,checked(file)));
  }
  return <div className="reg-requests">
    {needed.length>1&&<div className="reg-bulk">
      <strong>{t.request} · <bdi>{pending.length} / {needed.length}</bdi></strong>
      <input type="file" hidden multiple ref={input} aria-label={t.selectBatch} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
        disabled={busy||!empty.length} onChange={e=>{bulk(e.currentTarget.files);e.currentTarget.value=""}}/>
      {empty.length>0?<button type="button" disabled={busy} onClick={()=>input.current?.click()}><Mark name="upload"/>{t.selectBatch}</button>:null}
    </div>}
    {problem&&<p role="alert">{t.mismatch}</p>}
    {row.needs.map(request=><section className="reg-request" key={request.id}>
      <strong className="reg-required"><Mark name="required"/>{requestText(request,locale)}</strong>
      {request.reason&&<p dir="auto">{request.reason}</p>}
      {request.available&&canUpload?<Replacement item={request} locale={locale} attachment={attachments[request.id]}
        change={v=>{setProblem(false);change(request.id,v)}} locked={busy} bulk={needed.length>1?bulk:undefined}/>:
        <Link className="reg-button" href={row.actionHref}>{t.docs}</Link>}
    </section>)}
    {pending.length>1&&<div className="reg-bulk"><span>{t.checkOrder}</span>
      {pending.length===2&&<button type="button" disabled={busy} onClick={()=>{
        const [a,b]=pending;if(!a||!b)return;
        change(a.item.id,checked(b.file));change(b.item.id,checked(a.file));
      }}><Mark name="both"/>{t.swap}</button>}
    </div>}
    {more&&!!needed.length&&<label className="reg-next-pending"><input type="checkbox" checked={automatic} disabled={busy} onChange={e=>setAutomatic(e.target.checked)}/>{t.nextPending}</label>}
    {(!!pending.length||busy)&&<button type="button" className="reg-button reg-primary" aria-live="polite" disabled={busy||refreshing}
      onClick={()=>submit(pending)}>{busy?t.sending:pending.some(p=>attachments[p.item.id]?.state==="interrupted")?t.retry:t.upload}
      {pending.length>1?" · "+pending.length:null}{!busy&&<Mark name="next"/>}
    </button>}
  </div>;
}
function Replacement({item,locale,attachment,change,locked,bulk}:{item:RequestRow;locale:Locale;attachment?:Attachment;change:(v?:Attachment)=>void;locked:boolean;bulk?:(files:FileList)=>void}){
  const input=useRef<HTMLInputElement>(null),box=useRef<HTMLDivElement>(null);
  const [drag,setDrag]=useState(false),[preview,setPreview]=useState(false);
  const t=registerCopy(locale),file=attachment?.file,state=attachment?.state,busy=locked||state==="sending",label=requestText(item,locale,true);
  function select(list:FileList|null){
    if(busy||!list?.length)return;
    if(list.length>1&&bulk&&!file){bulk(list);return}
    setPreview(false);
    change(list.length===1?checked(list[0]!):{state:"invalid"});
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
      {state==="closed"&&<p role="alert">{t.closed}</p>}
    </>}
  </div>;
}
