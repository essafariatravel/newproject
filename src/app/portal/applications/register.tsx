"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatCivilDate } from "../civil-calendar";
import { AgencyDateRange } from "../agency-calendar";
import { CASE_SORTS,caseSort } from "./case-workspace";
import { CaseSelectField } from "./case-select-field";
import { CaseQuickViewProvider } from "./case-quick-view";
import { CaseSelectionProvider,CaseSelect,CaseSelectAll,CaseSelectionToolbar } from "./case-selection";
import { CaseListMemory } from "./case-navigation";
import {nextOutstanding,ownsReply} from "./register-logic";
import { takeSearch } from "./register-memory";
import { registerCopy,requestText } from "./register-copy";
import { filterRegister,sendRequestedFile } from "./register-actions";
import { caseTone,Mark,RowActions,CriteriaDialog } from "./register-controls";
import { RegisterDetail,type Attachment } from "./register-detail";
import type { Locale,RegisterData,Criteria,RecordRow,RequestRow } from "./register-data";

type Option={value:string;label:string};
type Props={scope:string;locale:Locale;initial:RegisterData;term:string;selectedId:string;preset:"standard"|"compact";help:ReactNode;canCreate:boolean;canUpload:boolean;countries:Option[];statuses:Option[]};
type Memory={scope:string;context:string;path:string;criteria:Criteria;term:string;id:string;focus:string;top:number};
let memory:Memory|undefined;
// Like the prototype, keep the named view in tab memory only. No search
// string, traveller detail or identifier is copied to the URL or storage.
type View={scope:string;criteria:Criteria;density:Props["preset"]};
let savedView:View|undefined;
function signature(view:View){
  return JSON.stringify([view.scope,view.density,Object.entries(view.criteria).filter(([k,v])=>v&&k!=="page").sort(([a],[b])=>a.localeCompare(b))]);
}
const splitView="(min-width: 960px)";

export function Register({initial,locale,scope,term,selectedId,preset,help,canUpload,canCreate,countries,statuses}:Props){
  const t=registerCopy(locale);
  const [data,setData]=useState(initial),[text,setText]=useState(term),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const [density,setDensity]=useState(preset),[selecting,setSelecting]=useState(false);
  const [selected,select]=useState(selectedId||initial.rows[0]?.id||"");
  const [receipt,setReceipt]=useState<{row:RecordRow;index:number;sent:number}|null>(null);
  const [automatic,setAutomatic]=useState(false);
  const acknowledged=useRef(new Set<string>());
  const [files,setFiles]=useState<Record<string,Attachment>>({}),[notice,notify]=useState(""),[paused,pause]=useState(false);
  const wanted=useRef<Criteria>({...initial.query,q:term,page:String(initial.page)}),serial=useRef(0),timer=useRef<number>(undefined);
  const current=useRef(selected),inFlight=useRef(new Set<string>()),search=useRef<HTMLInputElement>(null);
  const table=useRef<HTMLDivElement>(null),main=useRef<HTMLDivElement>(null);
  const pendingFocus=useRef<Memory|undefined>(undefined);
  const {rows,queue,counts,query,context,page,pageCount,per}=data;
  const active=receipt?.row??rows.find(row=>row.id===selected)??rows[0];
  const filters=[["country",countries.find(c=>c.value===query.country)?.label],["status",statuses.find(s=>s.value===query.status)?.label],
    ["focus",query.focus?t[query.focus]:undefined],["missing",query.missing?t.missing:undefined]] as const;
  const criteriaCount=filters.filter(([,label])=>label).length;
  const count=criteriaCount+Number(query.sort!=="recent");
  const hasFilter=Boolean(criteriaCount||text||query.from||query.to);
  const [saved,setSaved]=useState<View>();
  const restoreView=useRef<View|undefined>(undefined),removed=useRef<View|undefined>(undefined);
  useEffect(()=>{
    if(savedView?.scope!==scope)savedView=undefined;
    setSaved(savedView);removed.current=restoreView.current=undefined;
  },[scope]);
  const snapshot:View={scope,criteria:{...query,q:text},density};
  const isMine=Boolean(saved?.scope===scope&&signature(saved)===signature(snapshot));
  function applyView(view:View){
    setDensity(view.density);setText(view.criteria.q??"");load({...view.criteria,page:"1"});
  }
  function saveView(draft:Criteria){
    const criteria={...query,q:text,status:draft.status,country:draft.country,focus:draft.focus,missing:draft.missing,sort:draft.sort||"recent"};
    savedView={scope,criteria,density};setSaved(savedView);restoreView.current=undefined;removed.current=undefined;
    notify(t.savedView);applyView(savedView);
  }
  function removeView(){
    removed.current=savedView;savedView=undefined;setSaved(undefined);restoreView.current=undefined;notify(t.removedView);
  }
  function toggleView(){
    if(!saved||saved.scope!==scope)return;
    if(isMine){
      applyView(restoreView.current??{scope,criteria:{sort:"recent",per:String(per)},density:preset});
      restoreView.current=undefined;
    }else{restoreView.current=snapshot;applyView(saved)}
  }
  const options=["all","attention","active","completed"] as const;

  function choose(id:string){
    current.current=id;select(id);setReceipt(null);
  }
  function load(params:Criteria,mode:"change"|"refresh"|"restore"="change",delay=0,restore?:Memory,advanceFrom?:{id:string;index:number}){
    pendingFocus.current=undefined;
    wanted.current=params;
    const ticket=++serial.current;
    window.clearTimeout(timer.current);setBusy(true);setError(false);
    if(mode==="change")choose("");
    const read=async()=>{
      try{
        const next=await filterRegister(params);
        if(!ownsReply(serial.current,ticket))return;
        setData(next);
        if(mode==="change")history.replaceState(null,"",next.context);
        wanted.current={...next.query,q:params.q,page:String(next.page)};
        const preferred=restore?.id||current.current;
        const id=next.rows.find(row=>row.id===preferred)?.id||next.rows[0]?.id||"";
        if(mode!=="refresh"||!next.rows.some(r=>r.id===current.current)){
          current.current=id;select(id);
        }
        if(mode!=="refresh"&&table.current)table.current.scrollTop=restore?.top||0;
        if(advanceFrom&&current.current===advanceFrom.id){
          const following=nextOutstanding(next.rows,advanceFrom.id,advanceFrom.index);
          if(following){
            choose(following.id);
            requestAnimationFrame(()=>{
              document.getElementById("reg-"+following.id)?.scrollIntoView({block:"nearest"});
              document.getElementById("reg-name")?.focus({preventScroll:true});
            });
          }
        }
        pendingFocus.current=restore;
      }catch{if(ticket===serial.current)setError(true)}
      finally{if(ticket===serial.current)setBusy(false)}
    };
    if(delay)timer.current=window.setTimeout(read,delay);else void read();
  }
  function update(values:Criteria){load({...wanted.current,page:"1",...values})}
  function find(value:string,delay=0){setText(value);load({...wanted.current,page:"1",q:value},"change",delay)}
  function reset(){setText("");load({sort:"recent",per:String(per)});search.current?.focus()}
  useEffect(()=>{
    const command=()=>{
      const q=takeSearch(scope);
      if(q!==undefined){setText(q);load({q,sort:"recent"});search.current?.focus();return true}
      return false;
    };
    const saved=memory;
    // Browser Back can restore the original server payload after a client filter
    // changed the address. Restore the matching in-memory criteria as a unit.
    const path=location.pathname+location.search;
    if(!command()&&saved?.scope===scope&&(saved.path===path||(!selectedId&&saved.context===initial.context))){
      setText(saved.term);
      load({...saved.criteria,q:saved.term},"restore",0,saved);
    }
    if(new URLSearchParams(location.search).has("q"))history.replaceState(null,"",initial.context);
    window.addEventListener("agency-register-search",command);
    return ()=>{window.clearTimeout(timer.current);serial.current++;window.removeEventListener("agency-register-search",command)};
  },[scope,initial,selectedId,term]);

  useEffect(()=>{
    const restore=pendingFocus.current;
    if(!restore||busy)return;
    const frame=requestAnimationFrame(()=>{
      if(pendingFocus.current!==restore)return;
      pendingFocus.current=undefined;
      if(table.current)table.current.scrollTop=restore.top;
      (document.getElementById(restore.focus)??search.current)?.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[data,busy]);
  useEffect(()=>{
    if(!receipt||busy)return;
    const button=main.current?.querySelector<HTMLButtonElement>(".reg-task button");
    if(button&&document.activeElement===document.body)button.focus({preventScroll:true});
  },[receipt,busy]);
  useEffect(()=>{
    if(!notice||paused)return;
    const id=window.setTimeout(()=>notify(""),4000);
    return ()=>window.clearTimeout(id);
  },[notice,paused]);
  useEffect(()=>{
    if(!Object.keys(files).length)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[files]);

  function show(row:RecordRow,source:HTMLElement,upload=false){
    if(busy)return;
    choose(row.id);
    requestAnimationFrame(()=>{
      if(current.current!==row.id)return;
      const pane=main.current?.querySelector<HTMLElement>(".reg-side");
      pane?.scrollTo({top:0});
      const focus=upload?pane?.querySelector<HTMLButtonElement>(".reg-attachment .reg-primary"):null;
      if(focus){focus.focus();return}
      if(!matchMedia(splitView).matches||source.matches(":focus-visible")){
        document.getElementById("reg-name")?.focus({preventScroll:true});
        pane?.scrollIntoView({block:"nearest"});
      }
    });
  }
  function backToList(){
    const source=document.getElementById("reg-"+selected)??search.current;
    source?.focus({preventScroll:true});
    source?.scrollIntoView({block:"nearest"});
  }
  async function copy(row:RecordRow){
    try{await navigator.clipboard.writeText(row.reference);notify(t.copied+" · "+row.reference)}
    catch{notify(t.copyError+" · "+row.reference)}
  }
  function change(id:string,value?:Attachment){
    setFiles(previous=>{const next={...previous};if(value)next[id]=value;else delete next[id];return next});
  }
  async function submit(row:RecordRow,pairs:{item:RequestRow;file:File}[]){
    if(!pairs.length||inFlight.current.has(row.id))return;
    inFlight.current.add(row.id);
    const pending=pairs.filter(({item})=>!acknowledged.current.has(item.id));
    const index=rows.findIndex(r=>r.id===row.id);
    let sent=0;
    for(const {item,file} of pending)change(item.id,{file,state:"sending"});
    try{
      for(const {item,file} of pending){
        const form=new FormData();
        form.set("applicationId",row.id);form.set("requestId",item.id);form.set("file",file);
        const result=await sendRequestedFile(form).catch(()=>"interrupted" as const);
        if(result!=="received"){
          change(item.id,{file,state:result});
          // Leave the rest for the agent to review. Never retry automatically.
          for(const other of pending.slice(sent+1))change(other.item.id,{file:other.file,state:"added"});
          break;
        }
        acknowledged.current.add(item.id);
        sent++;
        change(item.id);
      }
      const complete=row.needs.every(request=>acknowledged.current.has(request.id));
      if(!sent&&!complete)return;
      if(current.current===row.id&&complete){
        setReceipt({row,index,sent:row.needs.length});
        requestAnimationFrame(()=>main.current?.querySelector<HTMLElement>(".reg-task button")?.focus({preventScroll:true}));
      }else notify((sent>1?t.sentBatch+" · "+sent:t.received)+" · "+row.reference);
      load(wanted.current,"refresh",0,undefined,automatic&&complete?{id:row.id,index}:undefined);
    }finally{inFlight.current.delete(row.id)}
  }
  function next(){
    if(!receipt||busy)return;
    if(error){load(wanted.current,"refresh");return}
    const following=nextOutstanding(rows,receipt.row.id,receipt.index);
    choose(following?.id??rows[0]?.id??"");
    if(!following)search.current?.focus();
    else requestAnimationFrame(()=>{
      document.getElementById("reg-"+following.id)?.scrollIntoView({block:"nearest"});
      document.getElementById("reg-name")?.focus({preventScroll:true});
    });
  }
  const index=rows.findIndex(r=>r.id===active?.id);
  function stepTo(position:number){
    const row=rows[position];
    if(!row||busy||receipt)return;
    const button=document.getElementById("reg-"+row.id);
    choose(row.id);
    requestAnimationFrame(()=>{
      if(current.current!==row.id)return;
      if(button&&table.current){
        main.current?.querySelector(".reg-side")?.scrollTo({top:0});
        const scroller=table.current, box=scroller.getBoundingClientRect();
        const target=(button.closest("li")??button).getBoundingClientRect();
        const top=box.top;
        if(target.top<top)scroller.scrollTop+=target.top-top;
        else if(target.bottom>box.bottom)scroller.scrollTop+=target.bottom-box.bottom;
      }
    });
  }
  const toast=notice?<div role="status" className="reg-toast" onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)} onFocus={()=>pause(true)} onBlur={()=>pause(false)}>
    <bdi>{notice}</bdi>{notice===t.removedView&&<button type="button" onClick={()=>{
      if(removed.current?.scope===scope){savedView=removed.current;setSaved(savedView);removed.current=undefined}
      notify("");pause(false);
    }}>{t.undo}</button>}<button className="reg-icon" aria-label={t.close} onClick={()=>{notify("");pause(false)}}><Mark name="close"/></button>
  </div>:null;
  const detail=active?<>
    <button className="reg-back-list" type="button" onClick={backToList}><Mark name="back"/>{t.title}</button>
    <RegisterDetail key={active.id+active.updated+active.statusCode+active.needs.length} row={active} locale={locale} context={context} received={!!receipt}
      controls={<div className="reg-recordbar">
    <button className="reg-ref" type="button" aria-label={t.copy+" · "+active.reference} title={t.copy} onClick={()=>void copy(active)}>
      <bdi dir="ltr">{active.reference}</bdi><Mark name="copy"/>
    </button>
    {!receipt&&index>=0&&<div className="reg-browse" role="group" aria-label={t.onPage}>
      <button type="button" className="reg-icon" aria-label={t.prevCase} title={t.prevCase} aria-disabled={busy||index===0}
        onClick={()=>stepTo(index-1)}><Mark name="chevronBack"/></button>
      <bdi className="sr-only" dir="ltr">{index+1} / {rows.length}</bdi>
      <button type="button" className="reg-icon" aria-label={t.nextCase} title={t.nextCase} aria-disabled={busy||index===rows.length-1}
        onClick={()=>stepTo(index+1)}><Mark name="chevronNext"/></button>
    </div>}
    <RowActions key={active.id} row={active} context={context} t={t} copy={()=>void copy(active)} filter={()=>update({country:active.countryId})}/>
    </div>}
    next={next} refreshing={busy} canUpload={canUpload} attachments={files} change={change} submit={pairs=>void submit(active,pairs)}
    sent={receipt?.sent??0} more={rows.some(r=>r.id!==active.id&&r.needs.length>0)}
    automatic={automatic} setAutomatic={setAutomatic}/></>:null;
  const sortLabel=query.sort==="priority"?t.priorityShort:query.sort==="recent"?t.activity:t[query.sort];
  const total=counts[queue];
  const queueLabel=queue!=="all"?t[queue]:total===1?t.singular:t.plural;
  const changeDensity=()=>setDensity(density==="compact"?"standard":"compact");
  return <div className="reg" data-density={density} dir={locale==="ar"?"rtl":"ltr"} ref={main} onClickCapture={event=>{
    const link=(event.target as HTMLElement).closest<HTMLAnchorElement>("a");
    if(link?.pathname.startsWith("/portal/applications/")){
      const id=link.pathname.split("/").pop()||selected;
      memory={scope,context,path:location.pathname+location.search,criteria:{...query,page:String(page)},term:text,id,focus:"reg-"+id,top:table.current?.scrollTop||0};
    }
  }}>
    <CaseQuickViewProvider locale={locale} rows={rows.map(row=>({...row,progress:row.progress??"—"}))}>
    <CaseListMemory scope={scope} context={context} rows={rows.map(r=>({id:r.id,href:r.href}))}/>
    <header className="reg-head">
      <div className="reg-heading">
        <Link className="reg-home" href="/portal" aria-label={t.home}><Mark name="back"/></Link>
        <h1>{t.title}</h1>{help}
      </div>
      <div className="reg-head-actions">
      {saved?.scope===scope&&<button className="reg-view" aria-pressed={isMine} type="button" disabled={busy}
        onClick={toggleView} title={isMine?t.exitView:t.myView}><Mark name="star"/>{t.myView}</button>}
        <button className="reg-button" type="button" onClick={()=>setSelecting(v=>!v)} aria-pressed={selecting}>
          <Mark name={selecting?"close":"select"}/>{selecting?t.finish:t.select}
        </button>
        {canCreate&&<Link prefetch={false} className="reg-button reg-primary" href="/portal?start=visa"><Mark name="plus"/>{t.newCase}</Link>}
      </div>
      <div className="reg-filterbar">
      <form className="reg-search" role="search" onSubmit={e=>{e.preventDefault();find(text)}}>
        <Mark name="search"/><input data-directory-shortcut value={text} ref={search} autoComplete="off" spellCheck={false} maxLength={160} aria-label={t.search} placeholder={t.search}
          onChange={e=>find(e.target.value,210)} onKeyDown={e=>{if(e.key==="Escape"&&text){e.preventDefault();find("")}}}/>
        {text&&<button className="reg-icon" type="button" aria-label={t.clear} onClick={()=>{find("");search.current?.focus()}}><Mark name="close"/></button>}
      </form>
      <div className="reg-direct">
        {statuses.length>0&&<CaseSelectField name="status" id="reg-quick-status" icon={<Mark name="status"/>} label={t.status}
          value={query.status??""} options={[{value:"",label:t.allStatuses},...statuses]}
          onChange={value=>update({status:value||undefined})}/>}
        {countries.length>0&&<CaseSelectField name="country" id="reg-quick-country" icon={<Mark name="place"/>} label={t.country}
          value={query.country??""} options={[{value:"",label:t.country},...countries]}
          onChange={value=>update({country:value||undefined})}/>}
      </div>
      <div className="reg-tools">
        <AgencyDateRange locale={locale} from={query.from} to={query.to} onChange={(from,to)=>update({from,to})}/>
        <CriteriaDialog onSave={saveView} onRemove={saved?.scope===scope?removeView:undefined} t={t} criteria={query} update={update} countries={countries} statuses={statuses} count={count}/>
        <button className="reg-button reg-reset" type="button" title={t.reset} aria-label={t.reset} onClick={reset} disabled={!hasFilter&&query.sort==="recent"&&queue==="all"}><Mark name="reset"/></button>
      </div>
      </div>
    </header>
    {(hasFilter||query.sort!=="recent")&&<div className="reg-summary">
      {filters.map(([key,label])=>label?<button key={key} aria-label={t.removeFilter+" · "+label} type="button" onClick={()=>update({[key]:undefined})}>{label}<Mark name="close"/></button>:null)}
      {query.sort!=="recent"&&<button type="button" aria-label={t.removeFilter+" · "+t[query.sort]} onClick={()=>update({sort:"recent"})}>{t[query.sort]}<Mark name="close"/></button>}
      {(query.from||query.to)&&<button type="button" title={t.removeFilter} onClick={()=>update({from:undefined,to:undefined})}><bdi>{[query.from,query.to].map(d=>d?formatCivilDate(d,locale):"…").join(" – ")}</bdi><Mark name="close"/></button>}
      <button type="button" onClick={reset}>{t.reset}</button>
    </div>}
    <div className="reg-loading" role="status" aria-atomic="true">
      {busy?<span>{t.loading}</span>:<span className="sr-only">{t.title} · {t[queue]} · {counts[queue]}{active?" · "+active.traveller+" · "+active.status:""}</span>}
    </div>
    {error&&<div className="reg-error" role="alert">{t.unavailable} <button onClick={()=>load(wanted.current,"refresh")}>{t.retry}</button></div>}
    <div className="reg-grid" data-detail={!!active}>
      <section className="reg-list" aria-label={t.title} aria-busy={busy}>
        <CaseSelectionProvider rows={selecting?rows:[]} locale={locale}>
          <div className="reg-listbar">
            {selecting&&<CaseSelectAll/>}
            <label className="reg-chooser">
              <span><b>{total}</b> {queueLabel}</span>
              <select value={queue} aria-label={t.views} onChange={e=>{
                const key=e.target.value;
                update({queue:key==="completed"||key==="active"?key:undefined,documents:key==="attention"?"requested":undefined,work:undefined});
              }}>
                {options.map(key=><option key={key} value={key}>{t[key]} · {counts[key]}</option>)}
              </select>
            </label>
            <label className="reg-chooser">
              <span>{sortLabel}</span><Mark name="sort"/>
              <select aria-label={t.sort} value={query.sort} onChange={e=>update({sort:caseSort(e.target.value)})}>
                {CASE_SORTS.map(value=><option key={value} value={value}>{t[value]}</option>)}
              </select>
            </label>
          </div>
          <CaseSelectionToolbar/>
          <div className="reg-scroll" ref={table}>
            {rows.length?<ul aria-label={t.title}>{rows.map(row=>{
                const need=row.needs[0],state=need&&files[need.id]?.state,tone=caseTone(row);
                const label=state==="sending"?t.sending:state==="interrupted"?t.failed:need?requestText(need,locale):row.action==="cancellation"?t.pendingCancel:row.status;
                const chosen=!receipt&&active?.id===row.id;
                return <li key={row.id} data-active={chosen} data-required={!!need} data-tone={tone}>
                  {selecting&&<CaseSelect id={row.id} reference={row.reference}/>}
                  <button type="button" className="reg-pick" id={"reg-"+row.id} aria-controls="reg-details" aria-pressed={chosen} onClick={e=>show(row,e.currentTarget)}>
                    <strong><bdi>{row.traveller}</bdi></strong>
                    <span title={row.updated}><bdi aria-hidden="true">{row.activity}</bdi><bdi className="sr-only">{row.updated}</bdi></span>
                    <small>{row.country} · <bdi dir="ltr">{row.reference}</bdi><span className="sr-only"> · {row.visa}</span></small>
                    <span className="reg-status">
                      <Mark name={tone}/><span>{label}{need&&row.needs.length>1&&<bdi className="reg-extra"> +{row.needs.length-1}</bdi>}</span>
                      {need&&<span className="sr-only">{row.status}</span>}
                    </span>
                  </button>
                  {need&&canUpload&&need.available&&<button type="button" className="reg-send" onClick={e=>show(row,e.currentTarget,true)} aria-label={t.request+" · "+row.traveller+" · "+label}><Mark name="upload"/></button>}
                </li>;
              })}</ul>:<div className="reg-empty" role="status"><h2>{queue==="attention"&&!hasFilter?t.done:t.empty}</h2>
                {queue==="attention"&&!hasFilter&&<p>{t.none}</p>}
                {receipt?null:hasFilter?<button type="button" className="reg-button" onClick={reset}>{t.reset}</button>:queue!=="all"?<button type="button" className="reg-button" onClick={reset}>{t.viewAll}</button>:canCreate&&<Link className="reg-button reg-primary" href="/portal?start=visa">{t.newCase}</Link>}
              </div>}
          </div>
          {!!total&&<footer className="reg-pages">
            <button type="button" aria-label={t.prev} disabled={page<=1} onClick={()=>update({page:String(page-1)})}><Mark name="chevronBack"/></button>
            <span>{t.pageName} <bdi>{page} {t.of} {pageCount}</bdi></span>
            <button type="button" aria-label={t.forward} disabled={page>=pageCount} onClick={()=>update({page:String(page+1)})}><Mark name="chevronNext"/></button>
          </footer>}
          <div className="reg-preferences">
            {counts[queue]>20&&<label>{t.page}<select value={per} onChange={e=>update({per:e.target.value})}>{[20,50,100].map(n=><option key={n}>{n}</option>)}</select></label>}
            <button className="reg-density" aria-label={density==="compact"?t.normal:t.compact} type="button" onClick={changeDensity}><Mark name={density==="compact"?"normal":"compact"}/>{density==="compact"?t.normal:t.compact}</button>
          </div>
        </CaseSelectionProvider>
      </section>
      {detail&&<aside className="reg-side" id="reg-details" aria-label={t.stats}>{detail}</aside>}
    </div>
    {toast}
    </CaseQuickViewProvider>
  </div>;
}
