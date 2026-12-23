"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatCivilDate } from "../civil-calendar";
import { AgencyDateRange } from "../agency-calendar";
import { DestinationThumbnail } from "../agency-destination";
import { CaseSelectField } from "./case-select-field";
import { CaseQuickViewProvider } from "./case-quick-view";
import { CaseSelectionProvider,CaseSelect,CaseSelectAll,CaseSelectionToolbar } from "./case-selection";
import { CaseListMemory } from "./case-navigation";
import {nextOutstanding,ownsReply} from "./register-logic";
import { takeSearch } from "./register-memory";
import { registerCopy,requestText } from "./register-copy";
import { filterRegister,sendRequestedFile } from "./register-actions";
import { caseTone,Mark,RowActions,Sheet,CriteriaDialog } from "./register-controls";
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
const breakpoint="(min-width: 1200px)";

export function Register({initial,locale,scope,term,selectedId,preset,help,canUpload,canCreate,countries,statuses}:Props){
  const t=registerCopy(locale);
  const [data,setData]=useState(initial),[text,setText]=useState(term),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const [density,setDensity]=useState(preset),[wide,setWide]=useState(true),[open,setOpen]=useState(!!selectedId);
  const [selected,select]=useState(selectedId||initial.rows[0]?.id||"");
  const [receipt,setReceipt]=useState<{row:RecordRow;index:number;sent:number}|null>(null);
  const [automatic,setAutomatic]=useState(false);
  const acknowledged=useRef(new Set<string>());
  const [files,setFiles]=useState<Record<string,Attachment>>({}),[notice,notify]=useState(""),[paused,pause]=useState(false);
  const wanted=useRef<Criteria>({...initial.query,q:term,page:String(initial.page)}),serial=useRef(0),timer=useRef<number>(undefined);
  const current=useRef(selected),inFlight=useRef(new Set<string>()),trigger=useRef<HTMLElement|null>(null),search=useRef<HTMLInputElement>(null);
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
    if(mode==="change"){setOpen(false);choose("")}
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
    const mq=matchMedia(breakpoint);
    const resize=()=>{setWide(mq.matches);if(mq.matches)setOpen(false)};
    resize();mq.addEventListener("change",resize);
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
    return ()=>{window.clearTimeout(timer.current);serial.current++;window.removeEventListener("agency-register-search",command);mq.removeEventListener("change",resize)};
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

  function show(row:RecordRow,source:HTMLElement){
    trigger.current=source;
    if(current.current!==row.id)main.current?.querySelector(".reg-side")?.scrollTo({top:0});
    choose(row.id);setOpen(!matchMedia(breakpoint).matches);
  }
  function close(){
    setOpen(false);setReceipt(null);current.current="";
    const back=trigger.current?.isConnected?trigger.current:document.getElementById("reg-"+selected)??search.current;
    requestAnimationFrame(()=>{
      back?.focus({preventScroll:true});
      if(back&&(back.getBoundingClientRect().bottom>innerHeight||back.getBoundingClientRect().top<78)){
        back.scrollIntoView({block:"center"});
      }
    });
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
    if(!following){setOpen(false);search.current?.focus({preventScroll:true})}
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
    trigger.current=button;
    choose(row.id);
    requestAnimationFrame(()=>{
      if(current.current!==row.id)return;
      if(wide&&button&&table.current){
        main.current?.querySelector(".reg-side")?.scrollTo({top:0});
        const scroller=table.current, box=scroller.getBoundingClientRect();
        const target=(button.closest("tr")??button).getBoundingClientRect();
        const top=box.top+(scroller.querySelector("thead")?.offsetHeight??0);
        if(target.top<top)scroller.scrollTop+=target.top-top;
        else if(target.bottom>box.bottom)scroller.scrollTop+=target.bottom-box.bottom;
      }
      else main.current?.querySelector(".reg-sheet")?.scrollTo({top:0});
    });
  }
  const toast=notice?<div role="status" className="reg-toast" onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)} onFocus={()=>pause(true)} onBlur={()=>pause(false)}>
    <bdi>{notice}</bdi>{notice===t.removedView&&<button type="button" onClick={()=>{
      if(removed.current?.scope===scope){savedView=removed.current;setSaved(savedView);removed.current=undefined}
      notify("");pause(false);
    }}>{t.undo}</button>}<button className="reg-icon" aria-label={t.close} onClick={()=>{notify("");pause(false)}}><Mark name="close"/></button>
  </div>:null;
  const detail=active?<>
    {!wide&&<span className="sr-only" role="status">{active.traveller} · {active.status}</span>}
    <div className="reg-recordbar">
    <button className="reg-ref" type="button" aria-label={t.copy+" · "+active.reference} title={t.copy} onClick={()=>void copy(active)}>
      <bdi dir="ltr">{active.reference}</bdi><Mark name="copy"/>
    </button>
    {!receipt&&rows.length>1&&index>=0&&<div className="reg-browse" role="group" aria-label={t.onPage}>
      <button type="button" className="reg-icon" aria-label={t.prevCase} title={t.prevCase} aria-disabled={busy||index===0}
        onClick={()=>stepTo(index-1)}><Mark name="back"/></button>
      <bdi dir="ltr">{index+1} / {rows.length}</bdi>
      <button type="button" className="reg-icon" aria-label={t.nextCase} title={t.nextCase} aria-disabled={busy||index===rows.length-1}
        onClick={()=>stepTo(index+1)}><Mark name="next"/></button>
    </div>}
    </div>
    <RegisterDetail key={active.id+active.updated+active.statusCode+active.needs.length} row={active} locale={locale} context={context} received={!!receipt}
    next={next} refreshing={busy} canUpload={canUpload} attachments={files} change={change} submit={pairs=>void submit(active,pairs)}
    sent={receipt?.sent??0} more={rows.some(r=>r.id!==active.id&&r.needs.length>0)}
    automatic={automatic} setAutomatic={setAutomatic}/></>:null;
  const sort=(name:boolean)=>{
    const desc=name?"reverseName":"recent",asc=name?"name":"earliest",value=query.sort;
    const direction=value===asc?"ascending":value===desc?"descending":"none";
    return <th scope="col" aria-sort={direction}><button type="button" onClick={()=>update({sort:direction==="none"?(name?asc:desc):direction==="ascending"?desc:asc})}>
      {name?t.traveller:t.activity}<Mark name={direction==="none"?"both":"sort"}/></button></th>;
  };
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
      <h1>{t.title}</h1>{help}
      {saved?.scope===scope&&<button className="reg-view" aria-pressed={isMine} type="button" disabled={busy}
        onClick={toggleView} title={isMine?t.exitView:t.myView}><Mark name="star"/>{t.myView}</button>}
      <div className="reg-filterbar">
      <form className="reg-search" role="search" onSubmit={e=>{e.preventDefault();find(text)}}>
        <Mark name="search"/><input data-directory-shortcut value={text} ref={search} autoComplete="off" spellCheck={false} maxLength={160} aria-label={t.search} placeholder={t.search}
          onChange={e=>find(e.target.value,210)} onKeyDown={e=>{if(e.key==="Escape"&&text){e.preventDefault();find("")}}}/>
        {text&&<button className="reg-icon" type="button" aria-label={t.clear} onClick={()=>{find("");search.current?.focus()}}><Mark name="close"/></button>}
      </form>
      <div className="reg-direct">
        {statuses.length>0&&<CaseSelectField name="status" id="reg-quick-status" label={t.status}
          value={query.status??""} options={[{value:"",label:t.allStatuses},...statuses]}
          onChange={value=>update({status:value||undefined})}/>}
        {countries.length>0&&<CaseSelectField name="country" id="reg-quick-country" label={t.country}
          value={query.country??""} options={[{value:"",label:t.country},...countries]}
          onChange={value=>update({country:value||undefined})}/>}
      </div>
      <div className="reg-tools">
        <AgencyDateRange locale={locale} from={query.from} to={query.to} onChange={(from,to)=>update({from,to})}/>
        <CriteriaDialog onSave={saveView} onRemove={saved?.scope===scope?removeView:undefined} t={t} criteria={query} update={update} countries={countries} statuses={statuses} count={count}/>
      </div>
      </div>
    </header>
    <nav className="reg-tabs" aria-label={t.title}>
      {options.map(key=><button key={key} type="button" data-queue={key} aria-current={queue===key?"page":undefined}
        onClick={()=>update({queue:key==="completed"||key==="active"?key:undefined,documents:key==="attention"?"requested":undefined,work:undefined})}>
          {t[key]} <span key={counts[key]}>{counts[key]}</span></button>)}
      <button className="reg-density" aria-label={density==="compact"?t.normal:t.compact} type="button" onClick={changeDensity}><Mark name={density==="compact"?"normal":"compact"}/><span>{density==="compact"?t.normal:t.compact}</span></button>
    </nav>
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
        <CaseSelectionProvider rows={rows} locale={locale}>
          <CaseSelectionToolbar/>
          <div className="reg-scroll" ref={table}>
            {rows.length?<table aria-label={t.title}>
              <colgroup><col/><col/><col/><col/><col/><col/></colgroup>
              <thead><tr><th scope="col"><CaseSelectAll/></th>{sort(true)}<th scope="col">{t.country}</th><th scope="col">{t.status}</th>{sort(false)}<th scope="col"><span className="sr-only">{t.more}</span></th></tr></thead>
              <tbody>{rows.map(row=>{
                const need=row.needs[0],state=need&&files[need.id]?.state,tone=caseTone(row);
                const label=state==="sending"?t.sending:state==="interrupted"?t.failed:need?requestText(need,locale):row.action==="cancellation"?t.pendingCancel:row.status;
                return <tr key={row.id} data-active={!receipt&&active?.id===row.id&&(wide||open)} data-required={!!need} data-official={row.official} data-tone={tone}
                  onClick={e=>{
                    if((e.target as Element).closest("a,button,input,[popover],label,td:first-child")||window.getSelection()?.toString())return;
                    const source=document.getElementById("reg-"+row.id);
                    if(source)show(row,source);
                  }}>
                  <td><CaseSelect id={row.id} reference={row.reference}/></td>
                  <td><button type="button" className="reg-pick" id={"reg-"+row.id} aria-pressed={!receipt&&active?.id===row.id&&(wide||open)} aria-haspopup={wide?undefined:"dialog"} onClick={e=>show(row,e.currentTarget)}>
                    <strong><bdi>{row.traveller}</bdi></strong><small><bdi dir="ltr">{row.reference}</bdi></small>
                  </button></td>
                  <td><div className="reg-country"><DestinationThumbnail iso={row.iso}/><div>{row.country}<small><bdi>{row.visa}</bdi></small></div></div></td>
                  <td><button type="button" className="reg-status" aria-haspopup={wide?undefined:"dialog"} onClick={e=>{show(row,e.currentTarget);if(need&&wide)requestAnimationFrame(()=>main.current?.querySelector<HTMLButtonElement>(".reg-attachment .reg-primary")?.focus())}}>
                    <Mark name={tone}/><span>{label}{need&&row.needs.length>1&&<bdi className="reg-extra"> +{row.needs.length-1}</bdi>}</span>
                    <span className="sr-only">{need?" · "+row.status:""} · {row.traveller} · {row.reference}</span></button></td>
                  <td><span title={row.updated}><bdi aria-hidden="true">{row.activity}</bdi><bdi className="sr-only">{row.updated}</bdi></span></td>
                  <td><RowActions row={row} context={context} t={t} copy={()=>void copy(row)} filter={()=>update({country:row.countryId})}/></td>
                </tr>;
              })}</tbody></table>:<div className="reg-empty" role="status"><h2>{queue==="attention"&&!hasFilter?t.done:t.empty}</h2>
                {queue==="attention"&&!hasFilter&&<p>{t.none}</p>}
                {receipt?null:hasFilter?<button type="button" className="reg-button" onClick={reset}>{t.reset}</button>:queue!=="all"?<button type="button" className="reg-button" onClick={reset}>{t.viewAll}</button>:canCreate&&<Link className="reg-button reg-primary" href="/portal/applications/new">{t.newCase}</Link>}
              </div>}
          </div>
          {counts[queue]>20&&<footer className="reg-pages">
            <label>{t.page}<select value={per} onChange={e=>update({per:e.target.value})}>{[20,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
            <button disabled={page<=1} onClick={()=>update({page:String(page-1)})}>{t.prev}</button>
            <bdi>{page} / {pageCount}</bdi><button disabled={page>=pageCount} onClick={()=>update({page:String(page+1)})}>{t.forward}</button>
          </footer>}
        </CaseSelectionProvider>
      </section>
      {detail&&(wide?<aside className="reg-side" aria-label={t.stats}>{detail}</aside>:open?<Sheet locale={locale} close={close}>{detail}{toast}</Sheet>:null)}
    </div>
    {(!open||wide||!detail)&&toast}
    </CaseQuickViewProvider>
  </div>;
}
