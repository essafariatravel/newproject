"use client";
import {useRef,useEffect,useState} from "react";
import {hubCopy} from "@/lib/traveller-hub-copy";
import {safeLookupTerm,type TravellerMatch,type TravellerSource} from "@/lib/traveller-hub-policy";

type Lookup = {action:"search";q:string} | {action:"select";id:string};

export function TravellerLookup({locale,disabled,onChoose,suggestions=[],selected=false}:{suggestions?:{id:string;name:string;reference:string}[];selected?:boolean;locale:"fr"|"en"|"ar";disabled:boolean;onChoose:(s:TravellerSource)=>boolean}){
 const t=hubCopy[locale];
 const [open,setOpen]=useState(!selected&&!suggestions.length),[term,setTerm]=useState(""),[rows,setRows]=useState<TravellerMatch[]>([]);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const active=useRef<AbortController|null>(null);
 const delay=useRef<number|undefined>(undefined);
 const field=useRef<HTMLInputElement>(null);
 const toggle=useRef<HTMLButtonElement>(null);
 const results=useRef<HTMLDivElement>(null);
 const latest=useRef({disabled,onChoose});
 useEffect(()=>{latest.current={disabled,onChoose}},[disabled,onChoose]);
 useEffect(()=>{
   if(disabled)setBusy(false);
   return ()=>{
     window.clearTimeout(delay.current);
     active.current?.abort();
     active.current=null;
   };
 },[disabled]);

 function cancel(){
   window.clearTimeout(delay.current);
   active.current?.abort();
   active.current=null;
   setBusy(false);
 }
 function collapse(){
   cancel();
   setOpen(false);
   setMessage("");
   setRows([]);
   toggle.current?.focus({preventScroll:true});
 }
 async function request(payload:Lookup){
   cancel();
   if(latest.current.disabled)return;
   const c=new AbortController();
   active.current=c;
   const limit=window.setTimeout(()=>c.abort(),12000);
   setBusy(true);
   setMessage("");
   try{
     const r=await fetch("/api/agency/travellers",{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify(payload),cache:"no-store",signal:c.signal});
     if(!r.ok)throw Error("Unavailable");
     const data=await r.json();
     if(active.current!==c||latest.current.disabled)return;
     if(c.signal.aborted)throw Error("Timeout");
     if(payload.action==="search"){
       if(!Array.isArray(data.rows))throw Error("Unavailable");
       setRows(data.rows);
       if(!data.rows.length)setMessage(t.empty);
     }else{
       if(data.source?.id!==payload.id)throw Error("Unavailable");
       if(latest.current.onChoose(data.source)){setTerm("");collapse()}
     }
   }catch{
     if(active.current===c)setMessage(t.unavailable);
   }finally{
     window.clearTimeout(limit);
     if(active.current===c){active.current=null;setBusy(false)}
   }
 }
 function search(value:string){
   const q=safeLookupTerm(value);
   if(q)void request({action:"search",q});
   else setMessage(t.minChars);
 }
 function update(value:string,composing:boolean){
   cancel();
   setTerm(value);
   setRows([]);
   setMessage("");
   if(!composing && safeLookupTerm(value)){
     delay.current=window.setTimeout(()=>search(value),320);
   }
 }
 function focusRow(i:number){
   const buttons=results.current?.querySelectorAll<HTMLButtonElement>("button");
   if(!buttons?.length)return;
   if(i<0)field.current?.focus();
   else buttons[Math.min(i,buttons.length-1)]?.focus();
 }

 const recentLabel={fr:"Voyageurs récents",en:"Recent travellers",ar:"مسافرون حديثون"}[locale];
 const lookupLabel={fr:"Autre voyageur",en:"Another traveller",ar:"مسافر آخر"}[locale];
 return <div className="th-lookup" onKeyDown={e=>{
   if(e.key==="Escape"&&open&&!e.nativeEvent.isComposing){e.preventDefault();collapse()}
 }}>
   {!open&&!selected&&suggestions.length>0&&<div className="p36-recent" role="group" aria-label={recentLabel}>
     {suggestions.map(r=><button type="button" disabled={busy||disabled} key={r.id} title={r.name+" · "+r.reference}
       onClick={()=>void request({action:"select",id:r.id})}>
       <span aria-hidden="true">{r.name.trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]).join("").toUpperCase()}</span>
       <bdi>{r.name}</bdi><small>{r.reference}</small>
     </button>)}
   </div>}
   {!open&&(busy||message)&&<small role="status">{busy?t.searchBusy:message}</small>}
   <button type="button" ref={toggle} className="booking-link" aria-expanded={open} disabled={disabled||(!open&&busy)}
     onClick={()=>{
       if(open)collapse();
       else{setOpen(true);requestAnimationFrame(()=>field.current?.focus())}
     }} title={lookupLabel}>
       {!open&&(selected||suggestions.length)?<><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
       {selected?lookupLabel:{fr:"Autre",en:"Other",ar:"آخر"}[locale]}</>:<>{t.lookup} <span aria-hidden="true">{open?"−":"+"}</span></>}
     </button>
   {open&&<div className="th-lookup-body">
     <div className="th-search">
       <input ref={field} type="search" autoComplete="off" dir="auto" value={term} disabled={disabled}
         maxLength={100} className="input" aria-label={t.lookupHint} placeholder={t.search}
         onChange={e=>update(e.currentTarget.value,(e.nativeEvent as InputEvent).isComposing)}
         onCompositionEnd={e=>update(e.currentTarget.value,false)}
         onKeyDown={e=>{
           if(e.nativeEvent.isComposing)return;
           if(e.key==="ArrowDown"&&rows.length&&!busy){e.preventDefault();focusRow(0)}
           if(e.key==="Enter"){
             e.preventDefault();
             if(!busy){if(rows.length)focusRow(0);else search(term)}
           }
         }}/>
       <button type="button" className="btn-secondary" aria-label={t.searchAction} disabled={busy||disabled||!safeLookupTerm(term)}
         onClick={()=>search(term)}>
         <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
           <circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5"/>
         </svg>
         <span>{t.searchAction}</span>
       </button>
     </div>
     <small role="status" aria-live="polite">{busy?t.searchBusy:message||(rows.length?t.chooseIdentity:"")}</small>
     {rows.length>0&&<div ref={results} className="traveller-matches">
       {rows.map((r,i)=><button type="button" key={r.id} className="traveller-match"
         disabled={busy||disabled} onClick={()=>void request({action:"select",id:r.id})}
         onKeyDown={e=>{
           if(e.key==="ArrowDown"||e.key==="ArrowUp"){
             e.preventDefault();focusRow(i+(e.key==="ArrowDown"?1:-1));
           }
         }}>
         <span><strong><bdi>{r.name}</bdi></strong><small><bdi>{r.nationality} · {r.reference}</bdi></small></span>
         <span>{t.choose} <span className="directional" aria-hidden="true">→</span></span>
       </button>)}
     </div>}
   </div>}
 </div>;
}
