"use client";
import {useEffect,useRef,useState,type KeyboardEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {directoryCopy,directoryFinishingCopy} from "@/lib/traveller-directory-copy";
import {hubCopy} from "@/lib/traveller-hub-copy";
import {nationalityLabel} from "@/lib/nationalities";
import {useAgencyPopover} from "@/components/agency-popover-controller";
type Match={id:string;name:string;nationality:string;reference:string;passport:string};
export function TravellerDirectorySearch({locale,q,filter,sort,table}:{table?:boolean;locale:"fr"|"en"|"ar";q:string;filter:string;sort:"recent"|"name"|"expiry"}){
 const t=directoryCopy[locale],f=directoryFinishingCopy[locale],router=useRouter(),root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 const [retry,setRetry]=useState(0);
 const [value,setValue]=useState(q),[open,setOpen]=useState(false),[remote,setRemote]=useState<{q:string;rows:Match[];error:boolean}|null>(null);
 const term=value.trim();useAgencyPopover(root,open&&term.length>=2,setOpen,input);
 useEffect(()=>{
   if(!open||term.length<2)return;
   const c=new AbortController();
   let deadline:ReturnType<typeof setTimeout>|undefined;
   let current=true;
   const timer=setTimeout(async()=>{
     deadline=setTimeout(()=>c.abort(),12000);
     try{
       const response=await fetch("/api/agency/travellers",{method:"POST",headers:{"Content-Type":"application/json"},
         body:JSON.stringify({action:"directorySearch",q:term,filter,sort}),cache:"no-store",signal:c.signal});
       if(!response.ok)throw Error("Search");
       const data=await response.json();
       if(!Array.isArray(data.rows))throw Error("Search");
       if(current)setRemote({q:term,rows:data.rows,error:false});
     }catch{
       if(current)setRemote({q:term,rows:[],error:true});
     }finally{clearTimeout(deadline)}
   },250);
   return()=>{current=false;clearTimeout(timer);clearTimeout(deadline);c.abort()};
 },[term,open,filter,sort,retry]);
 const result=remote?.q===term?remote:null;
 // Keep native links and Enter-to-search. Arrow keys move focus only on explicit request.
 function navigate(event:KeyboardEvent<HTMLDivElement>){
  if(event.nativeEvent.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
  if(event.key==="Escape"&&open&&term.length>=2){
   event.preventDefault();
   input.current?.focus({preventScroll:true});
   setOpen(false);
   return;
  }
  if(!open||(event.key!=="ArrowDown"&&event.key!=="ArrowUp"))return;
  const links=Array.from(event.currentTarget.querySelectorAll<HTMLElement>(".td-suggestions a[href], .td-suggestions button"));
  if(!links.length)return;
  const index=links.findIndex(link=>link===event.target);
  const next=event.key==="ArrowDown"?index+1:index<0?links.length-1:index-1;
  event.preventDefault();
  (links[next]??input.current)?.focus();
 }
 return <div className="td-toolbar"><form className="td-search" action="/portal/applicants" role="search"><div ref={root} className="td-search-main" onKeyDown={navigate} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false)}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><label className="sr-only" htmlFor="traveller-q">{t.search}</label><input ref={input} id="traveller-q" data-directory-shortcut name="q" type="search" dir="auto" autoComplete="off" maxLength={100} value={value} placeholder={t.search} onFocus={()=>setOpen(true)} onChange={e=>{setValue(e.target.value);setRemote(null);setOpen(true)}} aria-controls={open&&term.length>=2?"traveller-suggestions":undefined} aria-keyshortcuts="ArrowDown ArrowUp"/><kbd aria-hidden="true">Ctrl K</kbd>{table&&<input type="hidden" name="view" value="table"/>}<input type="hidden" name="filter" value={filter}/><input type="hidden" name="sort" value={sort}/>{open&&term.length>=2?<div className="td-suggestions" id="traveller-suggestions" role="group" aria-label={t.suggestions}><p role="status">{t.suggestions}{result?.rows.length?<bdi> · {new Intl.NumberFormat(locale).format(result.rows.length)}</bdi>:null}</p>{!result?<small role="status">{t.searching}</small>:result.error?<div className="td-retry"><small role="status">{t.searchFail}</small><button type="button" onClick={()=>{
   input.current?.focus({preventScroll:true});
   setRemote(null);
   setRetry(n=>n+1);
 }}>{{fr:"Réessayer",en:"Try again",ar:"إعادة المحاولة"}[locale]}</button></div>:!result.rows.length?<small role="status">{t.noMatches}</small>:result.rows.map(r=><Link key={r.id} href={"/portal/applicants/"+r.id}><span><strong><bdi>{r.name}</bdi></strong><small>{nationalityLabel(r.nationality,locale)}{r.passport?<> · <bdi>{r.passport}</bdi></>:null}</small></span><span aria-hidden="true" className="td-arrow">→</span></Link>)}</div>:null}</div><button className="btn-primary td-search-submit" type="submit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>{hubCopy[locale].searchAction}</button></form><label className="td-sort" title={f.sort}><span className="sr-only">{f.sort}</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M6 3v17m-4-4 4 4 4-4m1-11h11M11 9h8m-8 4h5"/></svg><select aria-label={f.sort} value={sort} onChange={e=>{const params=new URLSearchParams({q:value.trim(),filter,sort:e.currentTarget.value,page:"1",...(table?{view:"table"}:{})});router.push("/portal/applicants?"+params.toString())}}><option value="recent">{f.recent}</option><option value="name">{f.name}</option><option value="expiry">{f.expiry}</option></select></label></div>
}
