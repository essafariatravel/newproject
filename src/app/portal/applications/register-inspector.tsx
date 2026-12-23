"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {readRegisterSection} from "./register-actions";
import {registerCopy} from "./register-copy";
import type {Locale,RecordRow} from "./register-data";
import {caseTabLink} from "./case-workspace";
import {Mark} from "./register-icon";
import {DocumentViewerProvider,DocumentPreviewButton} from "./document-viewer";
import {supportsDocumentPreview} from "./document-preview-blob";
import {ConversationComposer} from "../communications/communication-workspace";
import {CancellationRequest} from "./[id]/cancellation-request";

type Result=Awaited<ReturnType<typeof readRegisterSection>>;
type Section=Result["kind"];
type Activity=Extract<Result,{kind:"activity"}>;
type Props={row:RecordRow;context:string;locale:Locale};

export function useJourney(row:RecordRow,received:boolean){
  const [activity,set]=useState<Activity|null>(null);
  useEffect(()=>{
    if(row.statusCode==="DRAFT"||received||row.needs.length)return;
    let live=true;
    // Wait for the selection to settle before looking up programme-specific stages.
    const timer=window.setTimeout(()=>{
      void readRegisterSection(row.id,"activity").then(data=>{
        if(live&&data.kind==="activity"&&data.status===row.statusCode)set(data);
      }).catch(()=>{/* The History action lets the agent retry explicitly. */});
    },220);
    return ()=>{live=false;window.clearTimeout(timer)};
  },[row.id,row.statusCode,row.updated,row.needs.length,received]);
  return activity;
}
export function JourneyRail({activity,locale,row}:{activity:Activity|null;locale:Locale;row:RecordRow}){
  const t=registerCopy(locale);
  if(!activity?.steps.length||activity.status!==row.statusCode)return null;
  const labels={submitted:t.stageSubmit,documents:t.stageCheck,processing:t.stageProcess,embassy:t.stageEmbassy,decision:t.stageDecision};
  return <ol className="reg-rail" aria-label={t.journey}>
    {activity.steps.map((step,i)=>{
      const current=step.state==="current"||row.responsibility==="closed"&&i===activity.steps.length-1&&row.statusCode!=="CANCELLED";
      return <li key={step.key} data-state={step.state} aria-current={current?"step":undefined}>
        <span aria-hidden="true">{current?i+1:step.state==="done"?<Mark name="check"/>:i+1}</span>
        {labels[step.key]}
      </li>;
    })}
    {row.statusCode==="CANCELLED"&&<li aria-current="step"><span aria-hidden="true">×</span>{row.status}</li>}
  </ol>;
}

export function RegisterInspector({row,context,locale,activity}:Props&{activity:Activity|null}){
  const t=registerCopy(locale);
  const [section,choose]=useState<Section|null>(null);
  const [result,setResult]=useState<Result|null>(null);
  const [failed,fail]=useState(false);
  const request=useRef(0);
  const details=useRef<HTMLDivElement>(null);
  useEffect(()=>()=>{request.current++},[]);
  async function open(name:Section|null){
    const ticket=++request.current;
    choose(name);setResult(null);fail(false);
    if(!name)return;
    if(name==="activity"&&activity){setResult(activity);return}
    try{
      const data=await readRegisterSection(row.id,name);
      if(ticket!==request.current||name!==data.kind)return;
      setResult(data);
      requestAnimationFrame(()=>{
        if(ticket===request.current)details.current?.scrollIntoView({block:"nearest"});
      });
    }catch{if(ticket===request.current)fail(true)}
  }
  const link=(name:Section,title:string,icon:"file"|"message"|"history"|"ledger")=>
    <button type="button" aria-expanded={section===name} onClick={()=>void open(section===name?null:name)}>
      <Mark name={icon}/>{title}
    </button>;
  return <div className="reg-fold">
    <div role="group" className="reg-fold-buttons" aria-label={t.stats}>
      {link("activity",t.history,"history")}
      {row.showFiles&&link("documents",t.docs,"file")}
      {link("messages",t.messages,"message")}
      {row.showLedger&&link("finance",t.finance,"ledger")}
    </div>
    {section&&<div ref={details} className="reg-expanded" aria-busy={!failed&&!result}>
      {failed?<p role="alert">{t.unavailablePanel} <button type="button" onClick={()=>void open(section)}>{t.retry}</button></p>
        :!result?<p role="status">{t.loading}</p>:<SectionBody row={row} result={result} locale={locale}/>}
      <Link prefetch={false} href={section==="messages"?"/portal/communications?thread="+row.id:
        section==="finance"?"/portal/wallet?q="+encodeURIComponent(row.reference):caseTabLink(row.id,context,section)}>
        {section==="messages"?t.fullThread:t.openSection}<Mark name="next"/>
      </Link>
    </div>}
    {row.canCancel&&<div className="dossier-workspace reg-cancel">
      <CancellationRequest id={row.id} locale={locale} reference={row.reference}
        summary={row.traveller+" · "+row.destination} netPaid={null}/>
    </div>}
  </div>;
}

function SectionBody({row,result,locale}:{row:RecordRow;result:Result;locale:Locale}){
  const t=registerCopy(locale);
  switch(result.kind){
    case "activity":return <>
      {result.vfs&&<p>VFS · <bdi dir="ltr">{result.vfs}</bdi></p>}
      {!result.events.length?<p>{t.timelineEmpty}</p>:<ol className="reg-steps">
        {result.events.map(e=><li key={e.id}><strong>{e.title}</strong><time>{e.at}</time></li>)}
      </ol>}
    </>;
    case "documents":{
      const previews=result.files.filter(f=>!f.large&&supportsDocumentPreview(f.mime));
      return result.files.length?<DocumentViewerProvider locale={locale} files={previews}>
        <ul aria-label={t.caseFile}>{result.files.map(f=><li key={f.id} className="reg-doc">
          <div><strong>{f.label}</strong><small><bdi>{f.name}</bdi> · <bdi>{f.size}</bdi></small></div>
          {previews.includes(f)&&<DocumentPreviewButton id={f.id} locale={locale}>{t.preview}</DocumentPreviewButton>}
          <a href={"/api/documents/"+encodeURIComponent(f.id)} download aria-label={t.download+" · "+f.name} title={t.download}>
            <Mark name="download"/>
          </a>
        </li>)}</ul>
      </DocumentViewerProvider>:<p>{t.docsEmpty}</p>;
    }
    case "messages":return <>
      {result.messages.length?<ul className="reg-thread">
        {result.messages.map(m=><li key={m.id}>
          <small>{m.staff?"ESSAFARIA":t.agency} · <bdi>{m.at}</bdi></small>
          <p dir="auto">{m.body}</p>
        </li>)}
      </ul>:<p>{t.messagesEmpty}</p>}
      {result.canPost&&<div className="essafaria-communication">
        <ConversationComposer userId={result.userId} applicationId={row.id} locale={locale} back={"/portal/communications?thread="+row.id}
          latest={result.messages.at(-1)?.id??""} posted={false} requested={row.needs.length>0} terminal={row.responsibility==="closed"}/>
      </div>}
    </>;
    case "finance":return !result.entries.length?<p>{t.noCharge}</p>:<>
      <p className="reg-net">{t.net} <strong><bdi dir="ltr">{result.net}</bdi></strong></p>
      {result.entries.map(r=><div key={r.id} className="reg-transaction">
        <div><bdi>{r.reference}</bdi><bdi data-credit={r.credit} dir="ltr">{r.credit?"+":""}{r.amount}</bdi></div>
        <time>{r.at}</time>
        <dl><div><dt>{t.before}</dt><dd><bdi dir="ltr">{r.before}</bdi></dd></div>
            <div><dt>{t.after}</dt><dd><bdi dir="ltr">{r.after}</bdi></dd></div></dl>
      </div>)}
    </>;
  }
}
