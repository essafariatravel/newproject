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
    if(received)return;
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
  if(row.statusCode==="DRAFT"||!activity?.steps.length||activity.status!==row.statusCode)return null;
  const icons={submitted:"check",documents:"file",processing:"waiting",embassy:"embassy",decision:"approved"} as const;
  const labels={submitted:t.stageSubmit,documents:t.stageCheck,processing:t.stageProcess,embassy:t.stageEmbassy,decision:t.stageDecision};
  return <ol className="reg-rail" aria-label={t.journey}>
    {activity.steps.map((step,i)=>{
      const current=step.state==="current"||row.responsibility==="closed"&&i===activity.steps.length-1&&row.statusCode!=="CANCELLED";
      return <li key={step.key} data-state={step.state} aria-current={current?"step":undefined}>
        <span aria-hidden="true"><Mark name={step.state==="done"&&!current?"check":step.key==="decision"?"flag":icons[step.key]}/></span>
        {labels[step.key]}
      </li>;
    })}
    {row.statusCode==="CANCELLED"&&<li aria-current="step"><span aria-hidden="true">×</span>{row.status}</li>}
  </ol>;
}

export function RegisterInspector({row,context,locale,activity}:Props&{activity:Activity|null}){
  const t=registerCopy(locale);
  const [section,choose]=useState<Section|null>(null);
  const [expanded,expand]=useState(true);
  const hasProgress=row.progress&&row.progress!=="0/0";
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
  const link=(name:Section,title:string,value?:string)=>
    <button type="button" aria-expanded={section===name} onClick={()=>void open(section===name?null:name)}>
      {name==="messages"&&<Mark name="message"/>}
      <span>{title}{name!=="messages"&&<Mark name="chevronNext"/>}</span>
      {value&&<strong><bdi>{value}</bdi></strong>}
    </button>;
  return <div className="reg-fold">
    <div role="group" className="reg-fold-buttons" aria-label={t.stats}>
      {link("activity",t.history,row.updated)}
      {row.showLedger?link("finance",t.finance,row.fee):<div>{t.fee}<strong><bdi>{row.fee}</bdi></strong></div>}
      {link("messages",t.messages)}
    </div>
    {section&&<div ref={details} className="reg-expanded" aria-busy={!failed&&!result}>
      {failed?<p role="alert">{t.unavailablePanel} <button type="button" onClick={()=>void open(section)}>{t.retry}</button></p>
        :!result?<p role="status">{t.loading}</p>:<>
          {section==="activity"&&<dl>{[[t.estimate,row.estimate],[t.elapsed,row.elapsed]].map(([label,value])=>value?<div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>:null)}</dl>}
          <SectionBody row={row} result={result} locale={locale}/>
        </>}
      <Link prefetch={false} href={section==="messages"?"/portal/communications?thread="+row.id:
        section==="finance"?"/portal/wallet?q="+encodeURIComponent(row.reference):caseTabLink(row.id,context,section)}>
        {section==="messages"?t.fullThread:t.openSection}<Mark name="next"/>
      </Link>
    </div>}
    {row.showFiles&&<div className="reg-files">
      {activity?.attached&&section!=="documents"?<><button type="button" className="reg-attached" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
        <Mark name="clip"/>{t.attached}{hasProgress&&<bdi>{row.progress}</bdi>}<Mark name="chevronNext"/>
      </button>
      {expanded&&<SectionBody row={row} locale={locale} result={activity.attached}/>}</>
      :<button className="reg-attached" type="button" onClick={()=>void open(section==="documents"?null:"documents")} aria-expanded={section==="documents"}>
        <Mark name="clip"/>{t.attached}{hasProgress&&<bdi>{row.progress}</bdi>}
      </button>}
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
      const replacements=new Set(row.needs.filter(r=>r.replace&&r.checklistItemId).map(r=>r.checklistItemId));
      const current=result.files.filter((file,index,files)=>!file.family||!files.some((other,j)=>
        other.family===file.family&&(other.version>file.version||other.version===file.version&&j<index)));
      const previews=result.files.filter(f=>!f.large&&supportsDocumentPreview(f.mime));
      return result.files.length?<DocumentViewerProvider locale={locale} files={previews}>
        <ul aria-label={t.caseFile}>{current.map(f=><li key={f.id} className="reg-doc">
          <Mark name="file"/>
          <div>
            {previews.includes(f)?<DocumentPreviewButton id={f.id} locale={locale}><strong>{f.label}</strong><span className="sr-only">{t.preview} · {f.name}</span></DocumentPreviewButton>:<strong>{f.label}</strong>}
            <small title={f.name+" · "+f.size}><bdi>{f.name}</bdi></small>
          </div>
          {f.family&&replacements.has(f.family)?<span data-state="RESUBMISSION_REQUIRED">{t.replacement}</span>:<span data-state={f.state}>{f.status}</span>}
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
