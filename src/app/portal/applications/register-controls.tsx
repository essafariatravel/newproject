"use client";
import {CaseSelectField} from "./case-select-field";
import {useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import {CASE_FOCUSES,CASE_SORTS,caseTabLink} from "./case-workspace";
import type { Criteria,Locale,RecordRow } from "./register-data";
import { registerCopy } from "./register-copy";

const paths={
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6",
  sort:"M12 4v16m-6-6 6 6 6-6",both:"M8 10l4-4 4 4M8 14l4 4 4-4",
  filters:"M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8ZM14 10h4v4h-4ZM6 16h4v4H6Z",
  compact:"M3 5h18M3 10h18M3 15h18M3 20h18",normal:"M3 5h18M3 12h18M3 19h18",
  copy:"M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM3 15V5a2 2 0 0 1 2-2h10",
  close:"M6 6l12 12M6 18 18 6",upload:"M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5",
  next:"M4 12h16m-6-6 6 6-6 6",check:"m4 12 5 5L20 6",more:"M5 12h.1M12 12h.1M19 12h.1",
  file:"M6 3h8l5 5v13H5V3h1Zm7 0v6h6M9 13h6m-6 4h4",
  history:"M3 12a9 9 0 1 0 2-6L3 9m0-5v5h5m4-2v6l3 2",open:"M6 18 18 6M7 6h11v11",
  message:"M4 4h16v13H9l-5 4V4Zm4 5h8m-8 4h5",
};
export function Mark({name}:{name:keyof typeof paths}){
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==="more"?3.6:1.7} strokeLinecap="round" strokeLinejoin="round" data-mark={name}><path d={paths[name]}/></svg>;
}

type Option={value:string;label:string};
type Text=ReturnType<typeof registerCopy>;
export function CriteriaDialog({t,criteria,update,statuses,countries,count}:{t:Text;criteria:Criteria;update:(changes:Criteria)=>void;statuses:Option[];countries:Option[];count:number}){
  const [draft,setDraft]=useState<Criteria>({});
  const ref=useRef<HTMLDialogElement>(null);
  const select=(key:string,label:string,choices:Option[],empty?:string)=><div className="reg-criterion">
    <label htmlFor={"filter-"+key}>{label}</label>
    <CaseSelectField name={key} id={"filter-"+key} label={label}
      options={empty?[{value:"",label:empty},...choices]:choices} value={draft[key]??(key==="sort"?"recent":"")}
      onChange={value=>setDraft(d=>({...d,[key]:value||undefined}))}/>
  </div>;
  const dirty=Boolean(draft.country||draft.status||draft.focus||draft.missing||(draft.sort&&draft.sort!=="recent"));
  return <>
    <button type="button" className="reg-button" aria-haspopup="dialog" onClick={()=>{setDraft(criteria);ref.current?.showModal();ref.current?.querySelector(".reg-criteria")?.scrollTo(0,0)}}>
      <Mark name="filters"/>{t.filters}{count>0&&<b>{count}</b>}
    </button>
    <dialog className="reg-dialog" ref={ref} aria-label={t.filters} onClick={e=>{if(e.target===ref.current)ref.current?.close()}}>
      <form onSubmit={e=>{e.preventDefault();ref.current?.close();update({status:draft.status,country:draft.country,focus:draft.focus,missing:draft.missing,sort:draft.sort||"recent"})}}>
        <header><h2>{t.filters}</h2><button type="button" className="reg-icon" aria-label={t.close} onClick={()=>ref.current?.close()}><Mark name="close"/></button></header>
        <div className="reg-criteria">
        {select("country",t.country,countries,t.allCountries)}
        {select("status",t.status,statuses,t.allStatuses)}
        {select("focus",t.views,CASE_FOCUSES.map(value=>({value,label:t[value]})),t.allViews)}
        {select("sort",t.sort,CASE_SORTS.map(value=>({value,label:t[value]})))}
        <label className="reg-check"><input type="checkbox" checked={draft.missing==="1"} onChange={e=>setDraft({...draft,missing:e.target.checked?"1":undefined})}/>{t.missing}</label>
        </div>
        <footer><button type="button" disabled={!dirty} onClick={()=>setDraft({})}>{t.resetFilters}</button><button className="reg-button reg-primary">{t.apply}</button></footer>
      </form>
    </dialog>
  </>;
}

// The top layer escapes the scrolling table without inheriting a transformed
// offset parent. Tab and Escape work even with a custom text zoom.
export function RowActions({row,context,t,copy,filter}:{row:RecordRow;context:string;t:Text;copy:()=>void;filter:()=>void}){
  const opener=useRef<HTMLButtonElement>(null),surface=useRef<HTMLDivElement>(null);
  const [expanded,setExpanded]=useState(false);
  function close(restore=true){
    surface.current?.hidePopover();
    if(restore)opener.current?.focus({preventScroll:true});
  }
  function show(last=false){
    const trigger=opener.current,box=surface.current;
    if(!trigger||!box)return;
    if(box.matches(":popover-open")){close();return}
    box.showPopover();
    const position=()=>{
      const r=trigger.getBoundingClientRect(),rtl=getComputedStyle(trigger).direction==="rtl";
      const above=innerHeight-r.bottom<box.scrollHeight+14&&r.top>innerHeight-r.bottom;
      box.style.maxHeight=Math.max(64,(above?r.top:innerHeight-r.bottom)-14)+"px";
      box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,rtl?r.left:r.right-box.offsetWidth))+"px";
      box.style.top=Math.max(8,above?r.top-box.offsetHeight-4:r.bottom+4)+"px";
      box.style.transformOrigin=(rtl?"left ":"right ")+(above?"bottom":"top");
      box.dataset.above=String(above);
    };
    position();
    const onScroll=(event:Event)=>{
      if(event.target===box)return;
      const r=trigger.getBoundingClientRect();
      const bounds=trigger.closest(".reg-scroll")?.getBoundingClientRect();
      if(!trigger.isConnected||r.bottom<Math.max(0,bounds?.top??0)||r.top>Math.min(innerHeight,bounds?.bottom??innerHeight))close(false);
      else position();
    };
    window.addEventListener("resize",position);
    document.addEventListener("scroll",onScroll,true);
    box.addEventListener("beforetoggle",()=>{
      window.removeEventListener("resize",position);
      document.removeEventListener("scroll",onScroll,true);
    },{once:true});
    const items=box.querySelectorAll<HTMLElement>("button,a");
    items[last?items.length-1:0]?.focus({preventScroll:true});
  }
  function link(tab:string,icon:"file"|"history"|"message",text:string){
    return <Link prefetch={false} href={caseTabLink(row.id,context,tab)} onClick={()=>close(false)}><Mark name={icon}/>{text}</Link>;
  }
  return <>
    <button ref={opener} className="reg-icon" type="button" aria-label={t.more+" "+row.traveller} aria-expanded={expanded}
      aria-haspopup="dialog" onClick={()=>show()} onKeyDown={e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();show(e.key==="ArrowUp")}}}><Mark name="more"/></button>
    <div popover="auto" ref={surface} role="dialog" aria-label={t.more+" "+row.traveller} className="reg-menu"
      onToggle={e=>setExpanded(e.currentTarget.matches(":popover-open"))}
      onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))close(false)}}
      onKeyDown={e=>{
        if(e.key==="Escape"){e.preventDefault();close();return}
        const items=Array.from(e.currentTarget.querySelectorAll<HTMLElement>("a,button")),i=items.indexOf(e.target as HTMLElement);
        if(e.key==="Tab"&&((e.shiftKey&&i===0)||(!e.shiftKey&&i===items.length-1))){close();return}
        if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;
        e.preventDefault();items[e.key==="Home"?0:e.key==="End"?items.length-1:(i+(e.key==="ArrowDown"?1:-1)+items.length)%items.length]?.focus();
      }}>
      <Link prefetch={false} href={row.href} onClick={()=>close(false)}><Mark name="open"/>{t.open}</Link>
      {link("documents","file",t.docs)}{link("messages","message",t.messages)}{link("activity","history",t.history)}
      <button type="button" onClick={()=>{close();copy()}}><Mark name="copy"/>{t.copy}</button>
      <button type="button" onClick={()=>{close();filter()}}><Mark name="filters"/>{t.byCountry}</button>
    </div>
  </>;
}

export function Sheet({locale,close,children}:{locale:Locale;close:()=>void;children:ReactNode}){
  const box=useRef<HTMLDialogElement>(null);
  const drag=useRef<{id:number;y:number;last:number;time:number;velocity:number}|null>(null);
  function settle(dismiss:boolean){
    const el=box.current;if(!el)return;
    drag.current=null;
    const done=()=>{el.style.transform="";if(dismiss){el.close();close()}};
    if(matchMedia("(prefers-reduced-motion: reduce)").matches){done();return}
    const motion=el.animate([{transform:getComputedStyle(el).transform},{transform:dismiss?"translateY(100%)":"translateY(0px)"}],{duration:dismiss?135:185,easing:"cubic-bezier(.2,.8,.2,1)"});
    motion.onfinish=done;
  }
  return <dialog className="reg-sheet" ref={el=>{box.current=el;if(el&&!el.open)el.showModal()}}
    aria-labelledby="reg-name" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===box.current)close()}}>
    <div className="reg-handle" onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0||!box.current)return;
      const el=box.current,offset=Math.max(0,new DOMMatrixReadOnly(getComputedStyle(el).transform==="none"?undefined:getComputedStyle(el).transform).m42);
      el.getAnimations().forEach(a=>a.cancel());
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={id:e.pointerId,y:e.clientY-offset,last:e.clientY,time:e.timeStamp,velocity:0};
    }} onPointerMove={e=>{
      const d=drag.current;if(!d||d.id!==e.pointerId||!box.current)return;
      d.velocity=(e.clientY-d.last)/Math.max(1,e.timeStamp-d.time);d.time=e.timeStamp;d.last=e.clientY;
      box.current.style.transform="translateY("+Math.max(0,e.clientY-d.y)+"px)";
    }} onPointerUp={e=>{
      const d=drag.current;if(!d||d.id!==e.pointerId)return;
      const dy=e.clientY-d.y;settle(dy>12&&dy+(e.timeStamp-d.time<100?d.velocity*130:0)>Math.min(155,innerHeight*.24));
    }} onPointerCancel={()=>settle(false)}>
      <button className="reg-icon" type="button" aria-label={registerCopy(locale).close} onClick={close}><Mark name="close"/></button>
    </div>
    {children}
  </dialog>;
}
